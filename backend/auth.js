import { randomUUID, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import nodemailer from "nodemailer";
import {
  loginSchema,
  registrationSchema,
  profileSchema,
  addressSchema,
} from "../front/src/services/forms.ts";
import {
  random,
  hash,
  expires,
  send,
  check,
  requireUser,
  atomic,
} from "./core.js";
import { production } from "./db.js";
const derive = promisify(scrypt);
async function passwordHash(password, salt = random()) {
  const key = await derive(password, salt, 64, {
    N: 32768,
    r: 8,
    p: 3,
    maxmem: 64 * 1024 * 1024,
  });
  return { salt, digest: key.toString("hex") };
}
const publicUser = (u) =>
  u
    ? {
        id: u._id,
        role: u.role,
        firstName: u.firstName,
        lastName: u.lastName,
        email: u.email,
        phone: u.phone,
        addresses: u.addresses,
      }
    : null;
const email = z.string().trim().toLowerCase().email().max(254);
const password = loginSchema.shape.password.max(256);
const addr = addressSchema
  .extend({ id: z.uuid().optional() })
  .transform((a) => ({ ...a, id: a.id || randomUUID() }));
const cookie = "nafas_sid";
export function accounts(api, db) {
  const users = db.collection("users"),
    sessions = db.collection("sessions");
  async function rotate(req, res, user) {
    const secret = random(),
      id = hash(secret),
      owner = user?._id || "guest-" + randomUUID();
    await atomic(db, async (session) => {
      if (req.sid) await sessions.deleteOne({ _id: req.sid }, { session });
      await sessions.insertOne(
        { _id: id, owner, expires: expires() },
        { session },
      );
      if (user && req.owner && !req.user) {
        const guest = await db
          .collection("shopping")
          .findOne({ _id: req.owner }, { session });
        const current = await db
          .collection("shopping")
          .findOne({ _id: owner }, { session });
        if (guest) {
          const items = current?.items || [];
          for (const line of guest.items)
            if (
              !items.some(
                (i) =>
                  (i.customization?.id || i.variantId) ===
                  (line.customization?.id || line.variantId),
              )
            )
              items.push(line);
          await db.collection("shopping").replaceOne(
            { _id: owner },
            {
              items: items.slice(0, 100),
              coupon: guest.coupon || current?.coupon || "",
              favorites: [
                ...new Set([...(current?.favorites || []), ...guest.favorites]),
              ].slice(0, 500),
            },
            { upsert: true, session },
          );
          await db
            .collection("shopping")
            .deleteOne({ _id: req.owner }, { session });
        }
        await db
          .collection("designs")
          .updateMany(
            { owner: req.owner, order: { $exists: false } },
            { $set: { owner } },
            { session },
          );
      }
    });
    res.cookie(cookie, secret, {
      httpOnly: true,
      sameSite: "lax",
      secure: production,
      path: "/api",
      maxAge: 30 * 86400000,
    });
    req.owner = owner;
    req.user = user;
  }
  api.use(async (req, res, next) => {
    const token = req.headers.cookie?.match(
      /(?:^|;\s*)nafas_sid=([a-f0-9]{64})(?:;|$)/,
    )?.[1];
    if (token) {
      req.sid = hash(token);
      const record = await sessions.findOne({
        _id: req.sid,
        expires: { $gt: new Date() },
      });
      if (record) {
        req.owner = record.owner;
        if (!record.owner.startsWith("guest-"))
          req.user = await users.findOne({ _id: record.owner });
      }
    }
    next();
  });
  api.use(
    "/auth",
    rateLimit({
      windowMs: 600000,
      limit: 40,
      skip: (req) => req.method === "GET",
      skipSuccessfulRequests: true,
    }),
  );
  api.get("/auth/me", async (req, res) => {
    if (!req.owner) await rotate(req, res);
    send(res, publicUser(req.user));
  });
  api.post(
    "/auth/register",
    rateLimit({ limit: 12, windowMs: 600000 }),
    async (req, res) => {
      const { password: pw, ...profile } = registrationSchema
        .extend({ email, password })
        .parse(req.body);
      const user = {
        ...profile,
        _id: randomUUID(),
        role: "customer",
        addresses: [],
        ...(await passwordHash(pw)),
      };
      await users.insertOne(user);
      await rotate(req, res, user);
      send(res, publicUser(user));
    },
  );
  api.post("/auth/login", async (req, res) => {
    const input = z.object({ email, password }).parse(req.body);
    const user = await users.findOne({ email: input.email });
    const { digest } = await passwordHash(input.password, user?.salt);
    check(
      user &&
        timingSafeEqual(
          Buffer.from(digest, "hex"),
          Buffer.from(user.digest, "hex"),
        ),
      401,
      "E-mail ou mot de passe incorrect.",
    );
    await rotate(req, res, user);
    send(res, publicUser(user));
  });
  api.post("/auth/logout", async (req, res) => {
    await rotate(req, res);
    send(res);
  });
  api.post(
    "/auth/forgot-password",
    rateLimit({ windowMs: 900000, limit: 6 }),
    async (req, res) => {
      const address = email.parse(req.body.email);
      check(
        process.env.SMTP_URL && process.env.MAIL_FROM && process.env.PUBLIC_URL,
        503,
        "Le service de réinitialisation par e-mail est indisponible.",
      );
      const token = random();
      const found = await users.updateOne(
        { email: address },
        { $set: { reset: hash(token), until: expires(1 / 48) } },
      );
      if (found.matchedCount)
        await nodemailer.createTransport(process.env.SMTP_URL).sendMail({
          from: process.env.MAIL_FROM,
          to: address,
          subject: "NAFAS · Réinitialisation",
          text:
            "Lien valable 30 minutes : " +
            process.env.PUBLIC_URL +
            "/forgot-password#" +
            token,
        });
      send(res);
    },
  );
  api.post("/auth/reset", async (req, res) => {
    const input = z
      .object({ token: z.string().length(64), password })
      .parse(req.body);
    const credentials = await passwordHash(input.password);
    await atomic(db, async (session) => {
      const u = await users.findOneAndUpdate(
        { reset: hash(input.token), until: { $gt: new Date() } },
        { $set: credentials, $unset: { reset: "", until: "" } },
        { session },
      );
      check(u, 400, "Lien invalide ou expiré.");
      await sessions.deleteMany({ owner: u._id }, { session });
    });
    send(res);
  });
  api.patch("/users/me", requireUser, async (req, res) => {
    const update = profileSchema
      .extend({ email, addresses: z.array(addr).max(30) })
      .partial()
      .parse(req.body);
    if (update.email && req.user.email !== update.email) {
      check(req.user.role !== "admin", 403, "Adresse administrateur protégée.");
      update.reset = null;
    }
    const user = await users.findOneAndUpdate(
      { _id: req.owner },
      { $set: update },
      { returnDocument: "after" },
    );
    send(res, publicUser(user));
  });
  api.get("/addresses", requireUser, (req, res) =>
    send(res, req.user.addresses),
  );
  api.post("/addresses", requireUser, async (req, res) => {
    const a = addr.parse({ ...req.body, id: randomUUID() });
    check(req.user.addresses.length < 30);
    await users.updateOne({ _id: req.owner }, { $push: { addresses: a } });
    send(res, a);
  });
  api.patch("/addresses/:id", requireUser, async (req, res) => {
    const old = req.user.addresses.find((a) => a.id === req.params.id);
    check(old, 404);
    const a = addr.parse({ ...old, ...req.body, id: old.id });
    await users.updateOne(
      { _id: req.owner, "addresses.id": old.id },
      { $set: { "addresses.$": a } },
    );
    send(res, a);
  });
  api.delete("/addresses/:id", requireUser, async (req, res) => {
    await users.updateOne(
      { _id: req.owner },
      { $pull: { addresses: { id: req.params.id } } },
    );
    send(res);
  });
}
