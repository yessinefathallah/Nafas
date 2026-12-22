import { randomUUID } from "node:crypto";
import { z } from "zod";
import { checkoutSchema } from "../front/src/services/forms.ts";
import { stages } from "../front/src/types/index.ts";
import { send, check, atomic, admin, hash } from "./core.js";
import { basket, totals, resolveLines } from "./shopping.js";
import { readShipping } from "./shipping.js";
import { findCoupon } from "./coupons.js";
import { pendingEmail } from "./orderEmail.js";
import { stock } from "./catalog.js";
const input = z.object({
  checkout: checkoutSchema,
  requestId: z.uuid(),
  items: basket.min(1),
  code: z.string().max(40),
  direct: z.boolean().default(false),
  expectedTotal: z.number().nonnegative(),
});
function receipt(
  {
    _id,
    requestId,
    signature,
    history,
    owner,
    customer,
    confirmation,
    ...order
  },
  manager = false,
) {
  return manager
    ? {
        ...order,
        customer,
        ...(confirmation
          ? {
              confirmation: {
                state: confirmation.state,
                error: confirmation.error,
              },
            }
          : {}),
        owner: owner.startsWith("guest-") ? undefined : owner,
      }
    : order;
}
export function orders(api, db) {
  const orders = db.collection("orders"),
    products = db.collection("products");
  api.post("/orders", async (req, res) => {
    const owner = req.owner;
    check(owner, 401, "Session expirée. Rechargez la boutique.");
    const data = input.parse(req.body);
    const { checkout, requestId } = data;
    const signature = hash(JSON.stringify(data));
    const lookup = { owner, requestId };
    function previous(o) {
      check(
        o?.signature === signature,
        409,
        "Cette demande a déjà été traitée.",
      );
      return receipt(o);
    }
    const result = await atomic(db, async (session) => {
      const existing = await orders.findOne(lookup, { session });
      if (existing) return previous(existing);
      const { items, lines, docs, reserved } = await resolveLines(
        db,
        data.items,
        owner,
        session,
      );
      const coupon = await findCoupon(db, data.code, session);
      check(
        !data.code || coupon,
        409,
        "Ce code promotionnel est invalide, désactivé, expiré ou épuisé. Retirez-le avant de confirmer.",
      );
      const summary = totals(
        lines,
        coupon,
        checkout.delivery,
        await readShipping(db, session),
      );
      check(
        summary.total === data.expectedTotal,
        409,
        "Prix modifié. Actualisez le panier avant de confirmer.",
      );
      const id = "NF-" + randomUUID().slice(0, 13).toUpperCase();
      const order = {
        ...lookup,
        signature,
        id,
        createdAt: new Date().toISOString(),
        stage: stages[0],
        status: checkout.payment === "online" ? "simulation" : "received",
        customer: checkout,
        ...(checkout.payment === "cash"
          ? { confirmation: pendingEmail() }
          : {}),
        items,
        lines,
        delivery: checkout.delivery,
        payment: checkout.payment,
        ...summary,
      };
      if (coupon && order.status === "received") {
        // Competing checkouts write the same document, so a conflict retries
        // the whole transaction, including the eligibility and request ID checks.
        const redemption = await db
          .collection("coupons")
          .updateOne(
            { _id: coupon.code, active: true, uses: coupon.uses },
            { $inc: { uses: 1 } },
            { session },
          );
        check(
          redemption.matchedCount,
          409,
          "Ce code promotionnel n’est plus disponible.",
        );
      }
      await orders.insertOne(order, { session });
      if (order.status === "received")
        for (const p of docs) {
          for (const v of p.variants) v.stock -= reserved.get(v.id) || 0;
          p.version++;
          await products.replaceOne({ _id: p.id }, stock(p), { session });
        }
      for (const item of items) {
        if (!item.customization) continue;
        const design = item.customization.id;
        const stored = await db
          .collection("designs")
          .updateOne(
            { _id: design, owner, order: { $exists: false } },
            { $set: { order: id }, $unset: { expires: "" } },
            { session },
          );
        check(stored.matchedCount, 409, "Visuel déjà utilisé.");
        const files = await db
          .collection("faces")
          .updateMany({ design }, { $unset: { expires: "" } }, { session });
        check(
          files.matchedCount === item.customization.sides.length * 2,
          409,
          "Fichier manquant.",
        );
      }
      if (!data.direct)
        await db
          .collection("shopping")
          .updateOne(
            { _id: owner },
            { $set: { items: [], coupon: "" } },
            { session },
          );
      return receipt(order);
    }).catch(async (error) => {
      if (error.code !== 11000) throw error;
      return previous(await orders.findOne(lookup));
    });
    send(res, result);
  });
  api.get("/orders/me", async (req, res) => {
    check(req.owner, 401);
    send(
      res,
      (
        await orders
          .find({ owner: req.owner })
          .sort({ createdAt: -1 })
          .toArray()
      ).map((o) => receipt(o)),
    );
  });
  api.get("/orders/:id", async (req, res) => {
    check(req.owner, 401);
    const o = await orders.findOne({ owner: req.owner, id: req.params.id });
    check(o, 404, "Commande introuvable.");
    send(res, receipt(o));
  });
  api.get("/admin/orders", admin, async (req, res) => {
    const list = await orders.find().sort({ createdAt: -1 }).toArray();
    send(
      res,
      list.map((o) => receipt(o, true)),
    );
  });
  api.post("/admin/orders/:id/retry-email", admin, async (req, res) => {
    const updated = await orders.updateOne(
      {
        id: req.params.id,
        status: "received",
        stage: { $ne: "Annulée" },
        "confirmation.state": "failed",
      },
      { $set: { confirmation: pendingEmail() } },
    );
    check(updated.matchedCount, 409, "Envoi déjà traité ou commande annulée.");
    send(res);
  });
  api.patch("/admin/orders/:id", admin, async (req, res) => {
    const stage = z.enum(stages).parse(req.body.stage);
    const result = await atomic(db, async (session) => {
      const o = await orders.findOne({ id: req.params.id }, { session });
      check(o, 404);
      check(
        o.status === "received",
        409,
        "Le paiement de cette commande est simulé.",
      );
      if (o.stage === stage) return o;
      check(
        !["Annulée", "Livrée"].includes(o.stage),
        409,
        "Cette commande est clôturée.",
      );
      if (stage === "Annulée") {
        for (const item of o.items) {
          const p = await products.findOne(
            { _id: item.productId },
            { session },
          );
          const v = p?.variants.find((v) => v.id === item.variantId);
          if (!v) continue;
          v.stock += item.quantity;
          p.version++;
          await products.replaceOne({ _id: p.id }, stock(p), { session });
        }
      }
      await orders.updateOne(
        { _id: o._id },
        {
          $set: {
            stage,
            ...(stage === "Annulée" && o.confirmation?.state === "pending"
              ? { confirmation: { state: "cancelled" } }
              : {}),
          },
          $push: { history: { stage, by: req.owner, at: new Date() } },
        },
        { session },
      );
      return { ...o, stage };
    });
    send(res, receipt(result, true));
  });
}
