import { z } from "zod";
import { createHash, randomBytes } from "node:crypto";
export const random = () => randomBytes(32).toString("hex");
export const hash = (value) => createHash("sha256").update(value).digest("hex");
export const expires = (days = 30) => new Date(Date.now() + days * 86400000);
export const send = (res, data = null) => res.json({ data });
export function check(
  ok,
  status = 400,
  message = "Veuillez vérifier les données saisies.",
) {
  if (!ok) throw Object.assign(Error(message), { status, public: true });
}
export const text = z.string().trim().min(1).max(200);
export const key = z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/);
export const requireUser = (req, res, next) => {
  check(req.user, 401, "Connectez-vous pour continuer.");
  next();
};
export const admin = (req, res, next) => {
  check(req.user?.role === "admin", 403, "Accès réservé aux administrateurs.");
  next();
};
export const atomic = (db, work) =>
  db.client.withSession((s) => s.withTransaction(() => work(s)));
export const visible = ({ _id, ...data }) => data;
