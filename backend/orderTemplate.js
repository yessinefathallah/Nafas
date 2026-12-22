import { settings } from "../front/src/config/store.ts";
import { brand } from "../front/src/config/brand.ts";
import { deliveryLabels, paymentLabels } from "../front/src/config/commerce.ts";

const formatter = new Intl.NumberFormat(settings.locale, {
  style: "currency",
  currency: settings.currency,
  currencyDisplay: "code",
});
const money = (value) => formatter.format(value);
const dateFormat = new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "long",
  timeStyle: "short",
  timeZone: "Africa/Tunis",
});
const entities = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};
const escape = (value) => String(value).replace(/[&<>"']/g, (c) => entities[c]);
const multiline = (value) => escape(value).replace(/\r?\n/g, "<br>");
const table =
  'role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border-collapse:collapse"';
const caption =
  "font:700 11px/16px Arial,sans-serif;letter-spacing:1.5px;text-transform:uppercase;color:#89691d";
const fine = "font:13px/20px Arial,sans-serif;color:#57554e";
const rule = "border-bottom:1px solid #E5E2DA";
const amount = "text-align:right;white-space:nowrap;font-weight:bold";
const heading =
  "font:normal 25px/32px Georgia,serif;color:#161511;margin:0 0 12px";

export function orderMessage(o, origin, notes = new Map()) {
  const c = o.customer;
  const date = dateFormat.format(new Date(o.createdAt));
  const guest = o.owner.startsWith("guest-");
  const href = (path) => new URL(path, origin).href;
  const contact = href("/contact");
  const link = guest
    ? contact
    : href("/account/orders/" + encodeURIComponent(o.id));
  const action = guest ? "Contacter NAFAS" : "Voir ma commande";
  const address = [
    c.firstName + " " + c.lastName,
    c.street,
    c.postalCode + " " + c.city + ", " + c.governorate,
    "Tunisie",
    c.phone,
    c.email,
  ];
  const rows = o.lines.map((l) => {
    const design = l.customization;
    const photo = /^\/(?:nafas\/|api\/photos\/)[a-zA-Z0-9._-]+$/.test(l.image)
      ? href(l.image)
      : null;
    const detail = [l.variant, l.sku].filter(Boolean).join(" · ");
    const print = design
      ? [design.shape, design.sides.join(" / ")].join(" · ")
      : "";
    const note = design && notes.get(design.id);
    const quantity = l.quantity + " × " + money(l.price);
    const total = money((Math.round(l.price * 1000) * l.quantity) / 1000);
    return {
      text: [
        l.name,
        detail,
        print,
        note && "Note de personnalisation — " + note,
        quantity + " = " + total,
      ]
        .filter(Boolean)
        .join("\n"),
      html: `<tr><td style="padding:18px 0;${rule}">
     <table ${table}><tr>
     ${photo ? `<td width="84" valign="top" class="photo"><img width="68" src="${escape(photo)}" style="display:block;width:68px;height:auto;border-radius:3px" alt=""></td>` : ""}
     <td valign="top" style="overflow-wrap:anywhere">
       <strong style="font-size:15px">${escape(l.name)}</strong>
       <div style="${fine}">${escape(detail)}</div>
       ${print ? `<div style="${fine}">${escape(print)}</div>` : ""}
       <table ${table}><tr><td style="padding-top:8px;font-size:13px">${quantity}</td>
       <td style="padding-top:8px;font-size:14px;${amount}">${total}</td></tr></table>
     </td></tr></table>
     ${note ? `<div style="margin-top:12px;padding:12px 16px;background:#F7F6F2;border-left:2px solid #B89646;${fine}"><b>Note de personnalisation</b><br>${multiline(note)}</div>` : ""}
    </td></tr>`,
    };
  });
  const totals = [["Sous-total", money(o.subtotal)]];
  if (o.code)
    totals.push([
      "Remise " +
        o.code +
        " (−" +
        o.couponPercent.toLocaleString("fr-FR") +
        " %)",
      "−" + money(o.discount),
    ]);
  totals.push([
    deliveryLabels[o.delivery],
    o.shipping === 0 ? "Offerte" : money(o.shipping),
  ]);
  const total = money(o.total);
  const title = "Commande enregistrée";
  const intro =
    "Merci pour votre commande. Voici le détail des articles et le montant à régler à la livraison.";
  const subject = "NAFAS · Commande " + o.id + " enregistrée";
  const text = [
    title + " · " + o.id,
    date,
    "Bonjour " + c.firstName + ",",
    intro,
    ...rows.map((r) => r.text),
    totals.map((pair) => pair.join(" — ")).join("\n"),
    "Total à régler — " + total,
    paymentLabels[o.payment],
    "Adresse de livraison\n" + address.join("\n"),
    c.instructions && "Instructions de livraison\n" + c.instructions,
    action + " — " + link,
    "Pour toute question, indiquez la référence " +
      o.id +
      " à NAFAS · " +
      brand.phone,
  ]
    .filter(Boolean)
    .join("\n\n");
  const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
 <title>${escape(subject)}</title><style>
 @media only screen and (max-width:520px){.pad{padding-left:18px!important;padding-right:18px!important}.outer{padding:0!important}.photo{width:58px!important}.photo img{width:46px!important}.half{display:block!important;width:100%!important;padding:0 0 16px!important}.title{font-size:29px!important}.date{display:block!important;padding-top:4px}.ref{display:block!important;width:100%!important;text-align:left!important}}
 </style></head>
 <body style="margin:0;background:#eceae4;color:#242424">
 <div style="display:none;max-height:0;overflow:hidden">Commande ${escape(o.id)} · ${total} à régler à la livraison.</div>
 <table ${table} bgcolor="#eceae4"><tr><td align="center" class="outer" style="padding:28px 12px">
 <table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="#ffffff" style="max-width:620px;border-collapse:collapse;font:14px/21px Arial,sans-serif;color:#242424;overflow-wrap:anywhere">
 <tr><td bgcolor="#080808" align="center" style="padding:22px;border-bottom:3px solid #D4AF37"><img width="146" src="${escape(href(settings.logo))}" alt="NAFAS" style="display:block;color:#fff;width:146px"></td></tr>
 <tr><td class="pad" bgcolor="#F7F6F2" style="padding:28px 36px;${rule}">
 <table ${table}><tr><td class="ref" style="${caption}">${escape(o.id)}</td><td class="date ref" style="text-align:right;${fine}">${date}</td></tr></table>
 <h1 class="title" style="margin:12px 0 16px;font:normal 36px/1.15 Georgia,serif;color:#080808">${title}</h1>
 Bonjour ${escape(c.firstName)},<br>${intro}</td></tr>
 <tr><td class="pad" style="padding:24px 36px 0">
 <h2 style="${heading};${rule};padding-bottom:12px;margin-bottom:0">Vos articles</h2>
 <table ${table}>${rows.map((r) => r.html).join("")}</table>
 <table ${table}><tr><td colspan="2" height="12"></td></tr>
 ${totals.map(([label, value]) => `<tr><td style="padding:4px 0;${fine}">${escape(label)}</td><td style="text-align:right">${value}</td></tr>`).join("")}
 <tr><td colspan="2" height="12"></td></tr>
 <tr bgcolor="#080808"><td style="padding:15px 12px;color:#fff;font-size:14px">Total à régler</td><td style="padding:15px 12px;color:#e5c761;font-size:17px;${amount}">${total}</td></tr>
 </table></td></tr>
 <tr><td class="pad" style="padding:24px 36px 12px">
 <table ${table}><tr><td class="half" width="52%" valign="top" style="padding-right:16px;overflow-wrap:anywhere">
 <div style="${caption};margin-bottom:8px">Adresse de livraison</div>${address.map(escape).join("<br>")}</td>
 <td class="half" valign="top"><div style="${caption};margin-bottom:8px">Livraison</div>${deliveryLabels[o.delivery]}
 <div style="${caption};margin:16px 0 8px">Paiement</div>${paymentLabels[o.payment]}</td></tr></table>
 ${c.instructions ? `<div style="margin-top:16px;${fine}"><strong>Instructions de livraison</strong><br>${multiline(c.instructions)}</div>` : ""}
 </td></tr>
 <tr><td align="center" class="pad" style="padding:16px 36px 28px"><a href="${escape(link)}" style="display:inline-block;background:#080808;color:#fff;text-decoration:none;font:bold 14px Arial,sans-serif;padding:15px 26px;border-radius:2px">${action}</a></td></tr>
 <tr><td align="center" bgcolor="#F7F6F2" class="pad" style="padding:20px 36px;border-top:1px solid #E5E2DA;${fine}">Une question sur votre commande ? Indiquez la référence <strong>${escape(o.id)}</strong>.<br>
 <a style="color:#242424" href="${escape(brand.tel)}">${escape(brand.phone)}</a> &nbsp;·&nbsp; <a href="${escape(contact)}" style="color:#242424">Service client</a></td></tr>
 </table></td></tr></table></body></html>`;
  return { to: c.email, subject, text, html };
}
