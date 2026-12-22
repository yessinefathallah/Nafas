import sharp from "sharp";
import multer from "multer";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { check, send, atomic, expires } from "./core.js";
import { rateLimit } from "express-rate-limit";
import { shapes } from "../front/src/utils/freshener.ts";
const side = z.enum(["Recto", "Verso"]);
const framing = z.object({
  x: z.number().min(-1).max(1),
  y: z.number().min(-1).max(1),
  zoom: z.number().min(1).max(4),
  fit: z.boolean(),
  name: z.string().max(255),
});
const metadata = z.object({
  cut: z.object({
    shape: z.enum(shapes),
    ratio: z.number().min(0.5).max(1.6),
    radius: z.number().min(0).max(0.5),
  }),
  note: z.string().max(500),
  faces: z.partialRecord(side, framing),
});
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 4, fields: 1, fieldSize: 8192 },
});
export async function image(buffer, preview = false) {
  try {
    const img = sharp(buffer, {
      limitInputPixels: 32000000,
      failOn: "warning",
    });
    const { format } = await img.metadata();
    if (!["jpeg", "png", "webp"].includes(format)) throw Error();
    if (preview)
      return {
        buffer: await img
          .rotate()
          .resize({
            width: 1200,
            height: 1200,
            fit: "inside",
            withoutEnlargement: true,
          })
          .webp({ quality: 92 })
          .toBuffer(),
        mime: "image/webp",
      };
    await img.resize(16, 16).toBuffer();
    return { buffer, mime: "image/" + format };
  } catch {
    check(
      false,
      400,
      "Image non valide. Utilisez un fichier JPG, PNG ou WebP.",
    );
  }
}
export function media(api, db) {
  const designs = db.collection("designs"),
    files = db.collection("faces");
  api.post(
    "/designs",
    rateLimit({ windowMs: 600000, limit: 30 }),
    upload.fields(
      ["Recto", "Verso", "RectoPreview", "VersoPreview"].map((name) => ({
        name,
        maxCount: 1,
      })),
    ),
    async (req, res) => {
      check(req.owner, 401);
      let parsed;
      try {
        parsed = JSON.parse(req.body.meta);
      } catch {
        check(false);
      }
      const data = metadata.parse(parsed),
        id = randomUUID(),
        expiry = expires();
      const sides = Object.keys(data.faces);
      check(sides.length > 0);
      const parts = [];
      for (const name of sides) {
        for (const suffix of ["", "Preview"]) {
          const file = req.files[name + suffix]?.[0];
          check(file);
          const part = await image(file.buffer, !!suffix);
          parts.push({
            _id: id + name + suffix,
            design: id,
            expires: expiry,
            ...part,
          });
          if (!suffix) data.faces[name].mime = part.mime;
        }
      }
      await atomic(db, async (session) => {
        await designs.insertOne(
          { ...data, _id: id, owner: req.owner, expires: expiry },
          { session },
        );
        await files.insertMany(parts, { session });
      });
      send(res, { id, sides, shape: data.cut.shape });
    },
  );
  api.get("/designs/:id{/:file}", async (req, res) => {
    const d = await designs.findOne({ _id: req.params.id });
    check(
      d &&
        req.owner &&
        (d.owner === req.owner || (req.user?.role === "admin" && d.order)),
      404,
      "Visuel introuvable.",
    );
    if (!req.params.file)
      return send(res, { cut: d.cut, faces: d.faces, note: d.note });
    check(/^(Recto|Verso)(Preview)?$/.test(req.params.file));
    const f = await files.findOne({ _id: d._id + req.params.file });
    check(f, 404);
    res.type(f.mime).send(f.buffer.buffer);
  });
  api.delete("/designs/:id", async (req, res) => {
    check(req.owner, 401);
    await atomic(db, async (session) => {
      const d = await designs.deleteOne(
        { _id: req.params.id, owner: req.owner, order: { $exists: false } },
        { session },
      );
      if (d.deletedCount)
        await files.deleteMany({ design: req.params.id }, { session });
    });
    send(res);
  });
}
