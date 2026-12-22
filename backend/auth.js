import { randomUUID, timingSafeEqual } from "node:crypto";
import { passwordHash } from "./passwords.js";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { requestRecovery } from "./recovery.js";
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
        {
          _id: id,
          owner,
          expires: expires(),
          accessVersion: user?.accessVersion ?? 0,
        },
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
        if (!record.owner.startsWith("guest-")) {
          const account = await users.findOne({ _id: record.owner });
          if (
            account &&
            !account.disabled &&
            (account.accessVersion ?? 0) === (record.accessVersion ?? 0)
          )
            req.user = account;
          else req.owner = undefined;
        }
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
    check(!user.disabled, 403, "Ce compte est désactivé. Contactez NAFAS.");
    if (user.mustChangePassword) {
      // Exchange the one-use password for a reset-only grant, never a session.
      const changeToken = random();
      const exchanged = await users.updateOne(
        {
          _id: user._id,
          digest: user.digest,
          disabled: { $ne: true },
          mustChangePassword: true,
          temporaryUntil: { $gt: new Date() },
        },
        {
          $set: { reset: hash(changeToken), until: expires(1 / 96) },
          $unset: { temporaryUntil: "" },
        },
      );
      check(
        exchanged.matchedCount,
        401,
        "Mot de passe temporaire expiré ou déjà utilisé. Utilisez « Mot de passe oublié ».",
      );
      return send(res, { changeToken });
    }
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
      await requestRecovery(users, { email: address });
      send(res);
    },
  );
  api.post("/auth/reset", async (req, res) => {
    const input = z
      .object({ token: z.string().length(64), password })
      .parse(req.body);
    const previous = await users.findOne(
      {
        reset: hash(input.token),
        mustChangePassword: true,
        until: { $gt: new Date() },
      },
      { projection: { salt: 1, digest: 1 } },
    );
    if (previous) {
      const candidate = await passwordHash(input.password, previous.salt);
      check(
        candidate.digest !== previous.digest,
        400,
        "Choisissez un mot de passe différent du mot de passe temporaire.",
      );
    }
    const credentials = await passwordHash(input.password);
    await atomic(db, async (session) => {
      const u = await users.findOneAndUpdate(
        {
          disabled: { $ne: true },
          reset: hash(input.token),
          until: { $gt: new Date() },
        },
        {
          $set: credentials,
          $inc: { accessVersion: 1 },
          $unset: {
            reset: "",
            until: "",
            mustChangePassword: "",
            temporaryUntil: "",
          },
        },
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
