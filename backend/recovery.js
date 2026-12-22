import { hash, random, expires } from "./core.js";
import { deliver, mailConfig as recoveryConfig } from "./mail.js";
export { recoveryConfig };
export async function sendTemporaryPassword(config, to, password) {
  const link = new URL("/login", config.origin);
  return deliver(config, {
    from: config.from,
    to,
    subject: "NAFAS · Votre mot de passe temporaire",
    text: [
      "Bonjour,",
      "Un administrateur NAFAS a demandé la réinitialisation de votre accès.",
      "Votre mot de passe temporaire, valable une seule fois pendant 30 minutes :",
      password,
      "Connectez-vous avec votre adresse e-mail et ce mot de passe. Choisissez ensuite un nouveau mot de passe dans les 15 minutes.",
      link.href,
      "Ne communiquez ce mot de passe à personne. En cas d’expiration, utilisez « Mot de passe oublié ».",
      "L’équipe NAFAS",
    ].join("\n\n"),
  });
}
async function sendRecovery(config, to, token) {
  const { origin, from } = config;
  const link = new URL("/forgot-password", origin);
  link.hash = token;
  const message = {
    from,
    to,
    subject: "NAFAS · Réinitialisation de votre mot de passe",
    text: [
      "Bonjour,",
      "Pour choisir un nouveau mot de passe pour votre compte NAFAS, ouvrez ce lien dans les 30 minutes.",
      link.href,
      "Ce lien ne fonctionne qu’une fois. Si vous n’avez pas demandé ce changement, ignorez cet e-mail.",
      "L’équipe NAFAS",
    ].join("\n\n"),
  };
  return deliver(config, message);
}
export async function requestRecovery(users, filter) {
  const config = recoveryConfig();
  const token = random(),
    digest = hash(token);
  const found = await users.updateOne(
    { ...filter, disabled: { $ne: true } },
    { $set: { reset: digest, until: expires(1 / 48) } },
  );
  if (!found.matchedCount)
    return { error: "Compte indisponible. Actualisez la liste." };
  const result = await sendRecovery(config, filter.email, token);
  if (result.sent) return result;
  await users.updateOne(
    { email: filter.email, reset: digest },
    { $unset: { reset: "", until: "" } },
  );
  return result;
}
