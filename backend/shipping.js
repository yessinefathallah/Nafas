import { z } from "zod";
import { admin, send } from "./core.js";
import { defaultShipping } from "../front/src/config/commerce.ts";
const amount = z.number().nonnegative().max(1000000).multipleOf(0.001);
const schema = z.strictObject({
  standard: amount,
  express: amount,
  freeFrom: amount.positive(),
  freeEnabled: z.boolean(),
  showProgress: z.boolean(),
});
export async function readShipping(db, session) {
  const record = await db
    .collection("settings")
    .findOne({ _id: "shipping" }, { session });
  return record?.rates ?? defaultShipping;
}
export function shipping(api, db) {
  api.get("/shipping", async (req, res) => send(res, await readShipping(db)));
  api.patch("/admin/shipping", admin, async (req, res) => {
    const rates = schema.parse(req.body);
    await db
      .collection("settings")
      .updateOne(
        { _id: "shipping" },
        { $set: { rates, updatedAt: new Date(), updatedBy: req.owner } },
        { upsert: true },
      );
    send(res, rates);
  });
}
