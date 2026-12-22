import { findCoupon } from "./coupons.js";
import { discountMillimes } from "../front/src/config/coupons.ts";
import { z } from "zod";
import { key, check, send, expires, atomic } from "./core.js";
import { readShipping } from "./shipping.js";
import { shapes } from "../front/src/utils/freshener.ts";
import { minimumUnits, shippingFee } from "../front/src/config/commerce.ts";
export const line = z.object({
  productId: key,
  variantId: key,
  quantity: z.int().positive().max(1000000),
  customization: z
    .object({
      id: z.uuid(),
      sides: z.array(z.enum(["Recto", "Verso"])).max(2),
      shape: z.string().max(40),
    })
    .optional(),
});
export const basket = z.array(line).max(100);
const input = z.object({
  items: basket,
  favorites: z.array(key).max(500),
  coupon: z.string().max(40),
});
const lineId = (i) => i.customization?.id || i.variantId;
export function totals(lines, coupon, method, rates) {
  const code = coupon?.code ?? "";
  const percent = coupon?.percent ?? 0;
  const amount = lines.reduce(
    (sum, l) => sum + Math.round(l.price * 1000) * l.quantity,
    0,
  );
  const rebate = discountMillimes(amount, percent);
  const net = amount - rebate;
  const shipping = lines.length ? shippingFee(rates, method, net) : 0;
  return {
    code,
    couponPercent: percent,
    subtotal: amount / 1000,
    discount: rebate / 1000,
    shipping,
    total: (net + Math.round(shipping * 1000)) / 1000,
  };
}
export async function resolveLines(db, items, owner, session, strict = true) {
  const docs = await db
    .collection("products")
    .find(
      { _id: { $in: items.map((i) => i.productId) }, archived: { $ne: true } },
      { session },
    )
    .toArray();
  const lines = [],
    valid = [],
    seen = new Set(),
    reserved = new Map();
  for (const i of items) {
    const p = docs.find((p) => p.id === i.productId),
      v = p?.variants.find((v) => v.id === i.variantId);
    const available = v ? v.stock - (reserved.get(v.id) || 0) : 0;
    const custom = i.customization;
    if (
      !p ||
      !v ||
      !!custom !== !!p.customizable ||
      seen.has(lineId(i)) ||
      available < 1 ||
      (strict && available < i.quantity)
    ) {
      check(
        !strict,
        409,
        "Stock ou sélection modifiés. Vérifiez votre panier.",
      );
      continue;
    }
    const quantity = Math.min(available, i.quantity);
    if (quantity < minimumUnits(p.customizable)) {
      check(
        !strict,
        409,
        "Minimum de " +
          minimumUnits(p.customizable) +
          " exemplaires par modèle personnalisé.",
      );
      continue;
    }
    let customization;
    if (custom) {
      const design = await db.collection("designs").findOne(
        {
          _id: custom.id,
          owner,
          order: { $exists: false },
          expires: { $gt: new Date() },
        },
        { session },
      );
      if (!design || !shapes.includes(design.cut.shape)) {
        check(!strict, 409, "Visuel indisponible. Importez-le de nouveau.");
        continue;
      }
      customization = {
        id: custom.id,
        shape: design.cut.shape,
        sides: Object.keys(design.faces),
      };
    }
    seen.add(lineId(i));
    reserved.set(v.id, (reserved.get(v.id) || 0) + quantity);
    valid.push({ ...i, quantity, customization });
    lines.push({
      name: p.name,
      sku: v.sku,
      image: v.image,
      variant: v.name,
      quantity,
      price: v.price,
      customization,
    });
  }
  return { items: valid, lines, docs, reserved };
}
export function shopping(api, db) {
  const collection = db.collection("shopping");
  async function handle(req, res) {
    check(req.owner, 401, "Session expirée. Rechargez la boutique.");
    const data = await atomic(db, async (session) => {
      const old = (await collection.findOne(
        { _id: req.owner },
        { session },
      )) || { items: [], favorites: [], coupon: "" };
      const path = req.path,
        method = req.method,
        id = req.params.id;
      const state =
        path === "/shopping" && method === "PATCH"
          ? input.parse(req.body)
          : old;
      if (path.startsWith("/cart/items")) {
        if (method === "POST") {
          const item = line.parse(req.body),
            prev = state.items.find((i) => lineId(item) === lineId(i));
          if (prev) prev.quantity += item.quantity;
          else state.items.push(item);
        } else if (method === "PATCH") {
          const item = state.items.find((i) => lineId(i) === id);
          check(item, 404);
          item.quantity = line.shape.quantity.parse(req.body.quantity);
        } else state.items = state.items.filter((i) => lineId(i) !== id);
      }
      if (path.startsWith("/wishlist/items")) {
        if (method === "POST") {
          const p = await db
            .collection("products")
            .findOne(
              { _id: key.parse(req.body.productId), archived: { $ne: true } },
              { session },
            );
          check(p, 404);
          state.favorites.push(p.slug);
        } else state.favorites = state.favorites.filter((s) => s !== id);
      }
      const { items, lines } = await resolveLines(
        db,
        basket.parse(state.items),
        req.owner,
        session,
        method !== "GET",
      );
      const matches = await db
        .collection("products")
        .find(
          { slug: { $in: state.favorites }, archived: { $ne: true } },
          { session },
        )
        .toArray();
      const favorites = matches.map((p) => p.slug),
        coupon = items.length
          ? await findCoupon(db, state.coupon, session)
          : null;
      check(favorites.length <= 500);
      const summary = totals(
        lines,
        coupon,
        "standard",
        await readShipping(db, session),
      );
      const value = { items, favorites, coupon: summary.code };
      if (method !== "GET")
        await collection.replaceOne(
          { _id: req.owner },
          { ...value, ...(!req.user ? { expires: expires() } : {}) },
          { upsert: true, session },
        );
      if (path.startsWith("/cart"))
        return {
          ...summary,
          items: items.map((i) => ({ ...i, id: lineId(i) })),
        };
      if (path.startsWith("/wishlist"))
        return matches.map((p) => ({ id: p.slug, productId: p.id }));
      return { ...value, couponPercent: summary.couponPercent };
    });
    send(res, data);
  }
  api.get(["/shopping", "/cart", "/wishlist"], handle);
  api.patch(["/shopping", "/cart/items/:id"], handle);
  api.post(["/cart/items", "/wishlist/items"], handle);
  api.delete(["/cart/items/:id", "/wishlist/items/:id"], handle);
}
