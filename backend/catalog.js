import { z } from "zod";
import { randomUUID } from "node:crypto";
import { minimumUnits } from "../front/src/config/commerce.ts";
import { categories } from "../front/src/data/catalog.ts";
import { check, send, admin, key, text, visible } from "./core.js";
import { image } from "./media.js";
const variant = z.object({
  id: key,
  name: text,
  price: z.number().positive().max(100000).multipleOf(0.001),
  stock: z.int().min(0).max(1000000),
});
const schema = z.object({
  id: key,
  version: z.int().positive().optional(),
  slug: key,
  sku: text,
  name: text,
  description: z.string().trim().min(1).max(5000),
  usage: z.string().max(2000),
  category: z.enum(categories.map((c) => c.slug)),
  option: text,
  featured: z.boolean(),
  archived: z.boolean().default(false),
  customizable: z.boolean().default(false),
  specifications: z.object({ Usage: z.string().max(200) }),
  image: z.string().max(4000000),
  variants: z.array(variant).min(1).max(50),
});
export function stock(product) {
  product.stock = product.variants.reduce((sum, v) => sum + v.stock, 0);
  for (const v of product.variants)
    v.available = v.stock >= minimumUnits(product.customizable);
  product.available = product.variants.some((v) => v.available);
  return product;
}
export function catalog(api, db) {
  const products = db.collection("products"),
    photos = db.collection("photos");
  api.get("/categories", (req, res) => send(res, categories));
  api.get("/products", async (req, res) => {
    const filter =
      req.user?.role === "admin" && req.query.archived === "1"
        ? {}
        : { archived: { $ne: true } };
    if (req.query.category) filter.category = key.parse(req.query.category);
    const q = String(req.query.q || "")
      .trim()
      .toLowerCase();
    const items = (await products.find(filter).toArray())
      .filter(
        (p) =>
          !q ||
          [p.name, p.description, p.category, p.sku]
            .join(" ")
            .toLowerCase()
            .includes(q),
      )
      .map((p) => visible(stock(p)));
    send(res, { items, total: items.length });
  });
  api.get("/products/:slug", async (req, res) => {
    const p = await products.findOne({
      slug: req.params.slug,
      archived: { $ne: true },
    });
    check(p, 404, "Produit introuvable.");
    send(res, visible(stock(p)));
  });
  api.get("/photos/:id", async (req, res) => {
    const photo = await photos.findOne({ _id: req.params.id });
    check(photo, 404);
    res
      .set("Cache-Control", "public, max-age=31536000, immutable")
      .type(photo.mime)
      .send(photo.buffer.buffer);
  });
  api.post("/admin/products", admin, async (req, res) => {
    const p = schema.parse(req.body);
    const old = await products.findOne({ _id: p.id });
    check(
      old?.version === p.version,
      409,
      "Le stock ou la fiche a changé. Rechargez la page.",
    );
    for (const field of ["id", "name"])
      check(
        new Set(p.variants.map((v) => v[field].toLowerCase())).size ===
          p.variants.length,
      );
    let photo;
    if (p.image !== old?.image) {
      check(p.image.startsWith("data:image/webp;base64,"));
      photo = {
        _id: randomUUID(),
        ...(await image(Buffer.from(p.image.split(",")[1], "base64"), true)),
      };
      p.image = "/api/photos/" + photo._id;
    }
    const product = stock({
      ...p,
      _id: p.id,
      slug: old?.slug || p.slug,
      customizable: old?.customizable ?? p.customizable,
      sku: p.sku.toUpperCase(),
      version: (p.version || 0) + 1,
      price: p.variants[0].price,
      range: true,
      bestseller: false,
      details: p.description,
      createdAt: old?.createdAt || new Date().toISOString(),
      images: photo ? [p.image] : old.images,
      variants: p.variants.map((v, i) => ({
        ...v,
        sku: p.sku + "-" + (i + 1),
        image: p.image,
      })),
    });
    await db.client.withSession((s) =>
      s.withTransaction(async () => {
        if (photo) await photos.insertOne(photo, { session: s });
        if (!old) await products.insertOne(product, { session: s });
        else
          check(
            (
              await products.replaceOne(
                { _id: p.id, version: p.version },
                product,
                { session: s },
              )
            ).matchedCount,
            409,
            "Fiche modifiée. Rechargez la page.",
          );
      }),
    );
    send(res, visible(product));
  });
  api.delete("/admin/products/:id", admin, async (req, res) => {
    const version = Number(req.query.version);
    check(
      (await products.deleteOne({ _id: req.params.id, version })).deletedCount,
      409,
      "Rechargez le catalogue avant de supprimer.",
    );
    send(res);
  });
}
