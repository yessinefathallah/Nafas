import { coupons } from "./coupons.js";
import { shipping } from "./shipping.js";
import express from "express";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import multer from "multer";
import { z } from "zod";
import { fileURLToPath } from "node:url";
import { manageUsers } from "./users.js";
import { accounts } from "./auth.js";
import { catalog } from "./catalog.js";
import { media } from "./media.js";
import { orders } from "./orders.js";
import { shopping } from "./shopping.js";
import { admin, send, text, check } from "./core.js";
import { production } from "./db.js";
export function appFor(db) {
  const app = express(),
    api = express.Router();
  app.disable("x-powered-by");
  // Only trust the nearest proxy on Render, never arbitrary forwarding chains.
  if (production && process.env.RENDER === "true") app.set("trust proxy", 1);
  app.use(
    helmet({
      strictTransportSecurity: production ? undefined : false,
      contentSecurityPolicy: {
        directives: {
          "img-src": ["'self'", "data:", "blob:"],
          "upgrade-insecure-requests": production ? [] : null,
        },
      },
    }),
  );
  app.use("/api", api);
  api.use((req, res, next) => {
    res.set("Cache-Control", "private, no-store");
    if (!["HEAD", "GET"].includes(req.method)) {
      const allowed = process.env.PUBLIC_URL
        ? [process.env.PUBLIC_URL]
        : [
            "http://localhost:5173",
            "http://127.0.0.1:5173",
            "http://localhost:3000",
            "http://127.0.0.1:3000",
          ];
      check(
        (!req.headers.origin || allowed.includes(req.headers.origin)) &&
          req.get("X-NAFAS") === "store",
        403,
        "Origine refusée.",
      );
    }
    next();
  });
  api.use(rateLimit({ windowMs: 60000, limit: 500 }));
  api.use("/admin/products", express.json({ limit: "5mb" }));
  api.use(express.json({ limit: "128kb" }));
  accounts(api, db);
  manageUsers(api, db);
  api.get("/health", async (req, res) => {
    await db.command({ ping: 1 });
    send(res, { ok: true });
  });

  catalog(api, db);
  media(api, db);
  shopping(api, db);
  shipping(api, db);
  coupons(api, db);
  orders(api, db);
  const email = z.string().trim().email().max(254).toLowerCase();
  const limit = rateLimit({ windowMs: 600000, limit: 12 });
  api.post("/contact", limit, async (req, res) => {
    const message = z
      .object({
        name: text,
        email,
        subject: text,
        message: z.string().trim().min(1).max(2000),
      })
      .parse(req.body);
    await db
      .collection("messages")
      .insertOne({ ...message, createdAt: new Date() });
    send(res);
  });
  api.post("/newsletter", limit, async (req, res) => {
    await db
      .collection("newsletter")
      .updateOne(
        { email: email.parse(req.body.email) },
        { $setOnInsert: { createdAt: new Date() } },
        { upsert: true },
      );
    send(res);
  });
  api.get("/admin/messages", admin, async (req, res) =>
    send(
      res,
      await db.collection("messages").find().sort({ createdAt: -1 }).toArray(),
    ),
  );
  api.get("/admin/newsletter", admin, async (req, res) =>
    send(
      res,
      await db
        .collection("newsletter")
        .find()
        .sort({ createdAt: -1 })
        .toArray(),
    ),
  );
  api.use((req, res) => res.status(404).json({ error: "Ressource inconnue." }));
  api.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    if (err.public) return res.status(err.status).json({ error: err.message });
    if (err.code === 11000)
      return res
        .status(409)
        .json({ error: "Cette adresse ou référence est déjà utilisée." });
    if (
      err instanceof z.ZodError ||
      err instanceof multer.MulterError ||
      err.status === 400 ||
      err.status === 413
    )
      return res
        .status(400)
        .json({ error: "Vérifiez les champs et la taille des fichiers." });
    console.error("API error", err.name, err.code);
    res.status(500).json({ error: "Service indisponible. Réessayez." });
  });
  const root = fileURLToPath(new URL("../front/dist/", import.meta.url));
  app.use(express.static(root));
  app.get("/{*path}", (req, res) => res.sendFile(root + "index.html"));
  return app;
}
