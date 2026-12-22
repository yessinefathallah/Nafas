import { randomBytes } from "node:crypto";
import { passwordHash } from "./passwords.js";
import { z } from "zod";
import { rateLimit } from "express-rate-limit";
import { admin, atomic, check, send, expires } from "./core.js";
import {
  requestRecovery,
  recoveryConfig,
  sendTemporaryPassword,
} from "./recovery.js";

const projection = {
  _id: 1,
  firstName: 1,
  lastName: 1,
  email: 1,
  phone: 1,
  role: 1,
  disabled: 1,
};
const present = ({ _id, disabled = false, ...fields }) => ({
  id: _id,
  disabled,
  ...fields,
});
const actionSchema = z.strictObject({
  action: z.enum([
    "promote",
    "demote",
    "disable",
    "enable",
    "revoke",
    "reset",
    "temporary",
  ]),
  email: z.email(),
  role: z.enum(["customer", "admin"]),
  disabled: z.boolean(),
});
export function manageUsers(api, db) {
  const users = db.collection("users");
  api.get("/admin/users", admin, async (req, res) => {
    const rows = await users
      .find({}, { projection })
      .sort({ lastName: 1, firstName: 1, _id: 1 })
      .toArray();
    send(res, rows.map(present));
  });
  api.post(
    "/admin/users/:id",
    admin,
    rateLimit({ windowMs: 60000, limit: 20 }),
    async (req, res) => {
      const id = z.uuid().parse(req.params.id);
      const { action, email, role, disabled } = actionSchema.parse(req.body);
      check(
        id !== req.owner,
        409,
        "Vous ne pouvez pas modifier votre propre accès.",
      );
      const target = {
        _id: id,
        email,
        role,
        disabled: disabled ? true : { $ne: true },
      };
      const stale = "Compte modifié. Actualisez la liste.";
      if (action === "reset") {
        check(!disabled, 409, "Ce compte est désactivé.");
        const sent = await requestRecovery(users, target);
        check(
          sent,
          503,
          "Envoi impossible. Vérifiez le compte et la configuration e-mail.",
        );
        return send(res);
      }
      let temporary;
      if (action === "temporary") {
        check(
          !disabled && role === "customer",
          409,
          "Réservé aux comptes clients actifs.",
        );
        const config = recoveryConfig();
        const account = await users.findOne(target, {
          projection: { accessVersion: 1 },
        });
        check(account, 409, stale);
        // Do not replace credentials on delivery failure or a concurrent access change.
        target.accessVersion = account.accessVersion ?? { $exists: false };
        const password = randomBytes(15).toString("base64url");
        temporary = await passwordHash(password);
        const sent = await sendTemporaryPassword(config, email, password);
        check(
          sent,
          503,
          "Envoi impossible. Le mot de passe actuel reste valide.",
        );
      }
      const changes = {
        temporary: {
          ...temporary,
          mustChangePassword: true,
          temporaryUntil: expires(1 / 48),
        },
        promote: { role: "admin" },
        demote: { role: "customer" },
        disable: { disabled: true },
        enable: { disabled: false },
        revoke: {},
      };
      if (action === "promote" || action === "demote")
        check(!disabled && role !== changes[action].role, 409, stale);
      if (action === "enable" || action === "disable")
        check(disabled !== changes[action].disabled, 409, stale);
      const result = await atomic(db, async (session) => {
        // Serialize changes involving the acting admin, including cross-demotions.
        const actor = await users.updateOne(
          { _id: req.owner, role: "admin", disabled: { $ne: true } },
          { $inc: { managementActions: 1 } },
          { session },
        );
        check(actor.matchedCount, 403, "Accès refusé.");
        const row = await users.findOneAndUpdate(
          target,
          {
            $set: {
              ...changes[action],
              accessChangedBy: req.owner,
              accessChangedAt: new Date(),
            },
            $unset: {
              reset: "",
              until: "",
              ...(action === "temporary" ? {} : { temporaryUntil: "" }),
            },
            $inc: { accessVersion: 1 },
          },
          { session, projection, returnDocument: "after" },
        );
        check(row, 409, stale);
        await db.collection("sessions").deleteMany({ owner: id }, { session });
        return present(row);
      });
      send(res, result);
    },
  );
}
