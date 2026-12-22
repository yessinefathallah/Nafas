import nodemailer from "nodemailer";
import { check } from "./core.js";

export function recoveryConfig() {
  const key = process.env.RESEND_API_KEY?.trim();
  const from = process.env.MAIL_FROM?.trim();
  const origin = process.env.PUBLIC_URL;
  const smtp = process.env.SMTP_URL;
  check(
    from && origin && (key || smtp),
    503,
    "Le service de réinitialisation par e-mail est indisponible.",
  );
  return { key, from, origin, smtp };
}

export async function sendRecovery({ key, from, origin, smtp }, to, token) {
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
  // Never log provider responses, addresses, credentials or reset links.
  try {
    if (!key) {
      await nodemailer.createTransport(smtp).sendMail(message);
      return true;
    }
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(10000),
      headers: {
        Authorization: "Bearer " + key,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ ...message, to: [to] }),
    });
    if (response.ok) return true;
    console.error(
      "Password recovery: Resend rejected request, HTTP",
      response.status,
    );
  } catch {
    console.error(
      key
        ? "Password recovery: Resend connection failed"
        : "Password recovery: SMTP delivery failed",
    );
  }
  return false;
}
