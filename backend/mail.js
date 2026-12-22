import nodemailer from "nodemailer";
import { z } from "zod";
import { check } from "./core.js";

export function mailConfig() {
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

// Provider errors can echo sensitive request details. Return only fixed hints.
function failure(provider, status, body) {
  const detail = [body?.code, body?.message, body?.name]
    .filter((v) => typeof v === "string")
    .join(" ");
  const prefix = provider + " (HTTP " + status + "). ";
  let hint;
  if (
    /unauthorized ip|ip address|ip not allowed|ip_not_authorized/i.test(detail)
  )
    hint =
      "Vérifiez les IP bloquées chez le fournisseur et comparez-les aux IP sortantes de Render.";
  else if (/not_enough_credits|quota|credit.*exhausted/i.test(detail))
    hint = "Vérifiez les crédits et le quota d’envoi du compte.";
  else if (status === 429)
    hint = "Limite d’envoi atteinte. Réessayez plus tard.";
  else if (status === 401 || /invalid.*key|key not found/i.test(detail))
    hint =
      "Vérifiez " +
      (provider === "Brevo"
        ? "BREVO_API_KEY (clé API, pas clé SMTP)"
        : "RESEND_API_KEY") +
      " dans Render.";
  else if (/sender|domain|from address|testing emails/i.test(detail))
    hint =
      "Vérifiez MAIL_FROM et la validation de l’expéditeur chez le fournisseur.";
  else if (status === 403)
    hint =
      "Vérifiez l’activation des e-mails transactionnels, les droits de la clé et les restrictions IP.";
  else if (status >= 500)
    hint = "Service temporairement indisponible. Réessayez plus tard.";
  else
    hint =
      "Vérifiez les adresses de l’expéditeur (MAIL_FROM) et du destinataire.";
  return { error: prefix + hint };
}
export async function deliver(
  { provider, key, smtp, sender },
  message,
  deliveryId,
) {
  const { to } = message;
  const label = deliveryId ? "Order confirmation: " : "Password recovery: ";
  // Never log provider responses, addresses, credentials or reset links.
  try {
    if (provider === "SMTP") {
      await nodemailer
        .createTransport(smtp, {
          connectionTimeout: 10000,
          greetingTimeout: 10000,
          socketTimeout: 15000,
        })
        .sendMail(message);
      return { sent: true };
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
          ...(message.html ? { htmlContent: message.html } : {}),
          ...(deliveryId ? { headers: { IdempotencyKey: deliveryId } } : {}),
        }
      : { ...message, to: [to] };
    const response = await fetch(endpoint, {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(10000),
      headers: {
        ...(brevo ? { "api-key": key } : { Authorization: "Bearer " + key }),
        "Content-Type": "application/json",
        ...(!brevo && deliveryId ? { "Idempotency-Key": deliveryId } : {}),
      },
      body: JSON.stringify(payload),
    });
    if (response.ok) return { sent: true };
    console.error(
      label + provider + " rejected request, HTTP",
      response.status,
    );
    const body = await response.json().catch(() => null);
    return {
      ...failure(provider, response.status, body),
      retry: response.status === 429 || response.status >= 500,
    };
  } catch {
    console.error(label + provider + " delivery failed");
    return {
      retry: true,
      error:
        provider === "SMTP"
          ? "Connexion SMTP impossible. Sur Render Free, configurez BREVO_API_KEY et MAIL_FROM."
          : "Connexion à " +
            provider +
            " impossible ou délai dépassé. Vérifiez les journaux avant de réessayer.",
    };
  }
}
