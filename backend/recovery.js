import nodemailer from "nodemailer";
import { z } from "zod";
import { check } from "./core.js";

export function recoveryConfig() {
  const brevo = process.env.BREVO_API_KEY?.trim();
  const key = brevo || process.env.RESEND_API_KEY?.trim();
  const from = process.env.MAIL_FROM?.trim();
  const origin = process.env.PUBLIC_URL;
  const smtp = process.env.SMTP_URL;
  check(
    from && origin && (key || smtp),
    503,
    "Le service de réinitialisation par e-mail est indisponible.",
  );
  if (brevo) {
    const parts = /^([^<>\r\n]*)<([^<>]+)>$/.exec(from);
    const email = (parts?.[2] ?? from).trim();
    check(
      z.email().safeParse(email).success &&
        !email.toLowerCase().endsWith("@resend.dev"),
      503,
      "Le service de réinitialisation par e-mail est indisponible.",
    );
    return {
      provider: "Brevo",
      key,
      origin,
      sender: { name: parts?.[1].trim() || "NAFAS", email },
    };
  }
  return { provider: key ? "Resend" : "SMTP", key, from, origin, smtp };
}

export async function sendRecovery(
  { provider, key, from, origin, smtp, sender },
  to,
  token,
) {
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
    if (provider === "SMTP") {
      await nodemailer.createTransport(smtp).sendMail(message);
      return true;
    }
    const brevo = provider === "Brevo";
    const endpoint = brevo
      ? "https://api.brevo.com/v3/smtp/email"
      : "https://api.resend.com/emails";
    const payload = brevo
      ? {
          sender,
          to: [{ email: to }],
          subject: message.subject,
          textContent: message.text,
        }
      : { ...message, to: [to] };
    const response = await fetch(endpoint, {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(10000),
      headers: {
        ...(brevo ? { "api-key": key } : { Authorization: "Bearer " + key }),
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });
    if (response.ok) return true;
    console.error(
      "Password recovery: " + provider + " rejected request, HTTP",
      response.status,
    );
  } catch {
    console.error("Password recovery: " + provider + " delivery failed");
  }
  return false;
}
