import { z } from "zod";
import { rateLimit } from "express-rate-limit";
import { admin, send, check } from "./core.js";
import {
  codeFormat,
  couponStatus,
  normalizeCode,
  seedCoupons,
} from "../front/src/config/coupons.ts";
const codeSchema = z
  .string()
  .transform(normalizeCode)
  .pipe(z.string().regex(codeFormat));
const values = z.strictObject({
  percent: z.number().min(0.01).max(100).multipleOf(0.01),
  active: z.boolean(),
  expiresOn: z.iso.date().nullable().optional(),
  usageLimit: z.int().positive().nullable().optional(),
});
const present = ({
  _id,
  percent,
  active,
  expiresOn = null,
  usageLimit = null,
  uses = 0,
}) => ({ code: _id, percent, active, expiresOn, usageLimit, uses });
export async function seedDiscounts(db) {
  for (const { code, percent, active } of seedCoupons)
    await db
      .collection("coupons")
      .updateOne(
        { _id: code },
        { $setOnInsert: { percent, active } },
        { upsert: true },
      );
  // Upgrade older codes once without resetting subsequent redemptions.
  const collection = db.collection("coupons");
  for await (const { _id } of collection.find({ uses: { $exists: false } })) {
    const uses = await db
      .collection("orders")
      .countDocuments({ code: _id, status: "received" });
    await collection.updateOne(
      { _id, uses: { $exists: false } },
      { $set: { uses } },
    );
  }
}
export async function findCoupon(db, value, session) {
  if (!value) return null;
  const code = normalizeCode(value);
  if (!codeFormat.test(code)) return null;
  const match = await db
    .collection("coupons")
    .findOne({ _id: code, active: true }, { session });
  const coupon = match && present(match);
  return coupon && couponStatus(coupon) === "Actif" ? coupon : null;
}
export function coupons(api, db) {
  const collection = db.collection("coupons");
  api.post(
    "/coupons/validate",
    rateLimit({ windowMs: 60000, limit: 30 }),
    async (req, res) => {
      const code = codeSchema.parse(req.body?.code);
      const coupon = await findCoupon(db, code);
      send(
        res,
        coupon ? { code, percent: coupon.percent, active: true } : null,
      );
    },
  );
  api.get("/admin/coupons", admin, async (req, res) => {
    const rows = await collection
      .find()
      .sort({ createdAt: -1, _id: 1 })
      .toArray();
    send(res, rows.map(present));
  });
  api.post("/admin/coupons", admin, async (req, res) => {
    const { code, ...fields } = values
      .extend({ code: codeSchema })
      .parse(req.body);
    const row = {
      _id: code,
      ...fields,
      uses: 0,
      createdAt: new Date(),
      updatedBy: req.owner,
    };
    try {
      await collection.insertOne(row);
    } catch (err) {
      check(err.code !== 11000, 409, "Ce code existe déjà.");
      throw err;
    }
    send(res, present(row));
  });
  api.patch("/admin/coupons/:code", admin, async (req, res) => {
    const code = codeSchema.parse(req.params.code);
    const fields = values.partial().parse(req.body);
    check(Object.keys(fields).length);
    const row = await collection.findOneAndUpdate(
      { _id: code },
      { $set: { ...fields, updatedAt: new Date(), updatedBy: req.owner } },
      { returnDocument: "after" },
    );
    check(row, 404, "Code introuvable.");
    send(res, present(row));
  });
}
