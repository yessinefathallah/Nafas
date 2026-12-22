import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { fixture, checkout, profile } from "./helpers.js";
import { processOrderEmail } from "../orderEmail.js";
import { orderMessage } from "../orderTemplate.js";

test("a private custom design includes only print details, public product photo and escaped notes", () => {
  const o = {
    owner: randomUUID(),
    id: "NF-1234",
    createdAt: "2026-12-22T12:00:00Z",
    customer: {
      ...checkout,
      firstName: "Amel <test>",
      instructions: "<img onerror=x>",
    },
    delivery: "express",
    payment: "cash",
    subtotal: 240,
    total: 255,
    shipping: 15,
    discount: 0,
    code: "",
    lines: [
      {
        name: "Arbre & parfum",
        variant: "Musc",
        sku: "A-123",
        image: "/nafas/rond.jpg",
        price: 8,
        quantity: 30,
        customization: {
          id: "secret-design",
          shape: "Ronde",
          sides: ["Recto", "Verso"],
        },
      },
    ],
  };
  const { html, text } = orderMessage(
    o,
    "https://store.example.org",
    new Map([["secret-design", "Mon logo <script>"]]),
  );
  for (const v of [html, text]) {
    for (const segment of [
      "NF-1234",
      "A-123",
      "Musc",
      "Ronde",
      "Recto / Verso",
      "30 ×",
      "240,000",
      "255,000",
      "Livraison express",
      "15,000",
      "Mon logo",
      checkout.street,
      "/account/orders/NF-1234",
    ])
      assert.ok(v.includes(segment), segment);
    assert.doesNotMatch(v, /secret-design|\/api\/designs/);
  }
  assert.match(html, /https:\/\/store.example.org\/nafas\/rond.jpg/);
  assert.match(html, /&lt;script&gt;/);
  assert.doesNotMatch(html, /<script>|<img onerror|<test>/);
});
test("cash checkout queues one email, hides internals, retries independently and ignores simulated orders", async (t) => {
  const { db, agent, base } = await fixture(t);
  const admin = agent(),
    guest = agent();
  const owner = await admin("/auth/register", {
    ...profile,
    password: randomUUID(),
  });
  await db
    .collection("users")
    .updateOne({ _id: owner.data.id }, { $set: { role: "admin" } });
  await guest("/auth/me");
  process.env.BREVO_API_KEY = "test";
  process.env.MAIL_FROM = "NAFAS <sender@example.org>";
  const messages = [];
  let status = 503;
  const original = globalThis.fetch;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (url.startsWith(base + "/api/")) return original(url, options);
    assert.equal(url, "https://api.brevo.com/v3/smtp/email");
    messages.push(JSON.parse(options.body));
    return Response.json({ messageId: "test" }, { status });
  });
  const request = {
    checkout: { ...checkout, email: "delivery@example.com" },
    requestId: randomUUID(),
    items: [
      {
        productId: "nafas-interieur-magic",
        variantId: "interieur-magic-0",
        quantity: 1,
      },
    ],
    expectedTotal: 32.3,
    code: "NAFAS10",
  };
  assert.equal(
    (await guest("/orders", { ...request, expectedTotal: 1 })).status,
    409,
  );
  const simulation = await guest("/orders", {
    ...request,
    requestId: randomUUID(),
    checkout: { ...checkout, payment: "online" },
  });
  assert.equal(simulation.data.status, "simulation");
  assert.equal(await processOrderEmail(db), false);
  const result = await guest("/orders", request);
  const id = result.data.id;
  assert.ok(id);
  assert.equal(result.data.confirmation, undefined);
  assert.equal((await guest("/orders", request)).data.id, id);
  assert.equal(messages.length, 0);
  const orders = db.collection("orders");
  const read = () => orders.findOne({ id });
  const work = await Promise.all([
    processOrderEmail(db),
    processOrderEmail(db),
  ]);
  assert.equal(work.filter(Boolean).length, 1);
  assert.equal(messages.length, 1);
  const mail = messages[0];
  assert.deepEqual(mail.to, [{ email: "delivery@example.com" }]);
  assert.deepEqual(mail.sender, { name: "NAFAS", email: "sender@example.org" });
  assert.ok(mail.subject.includes(id));
  for (const value of [mail.htmlContent, mail.textContent]) {
    for (const field of [
      id,
      "Intérieur Magic",
      "NAFAS10",
      "32,300",
      "8,000",
      "Contacter NAFAS",
      checkout.phone,
    ])
      assert.ok(value.includes(field), field);
    assert.doesNotMatch(value, /account\/orders|guest-/);
  }
  assert.equal((await read()).confirmation.state, "pending");
  assert.equal(await processOrderEmail(db), false);
  await orders.updateOne({ id }, { $set: { "confirmation.due": new Date(0) } });
  status = 401;
  await processOrderEmail(db);
  assert.equal(messages[1].headers.IdempotencyKey, mail.headers.IdempotencyKey);
  const failure = (await read()).confirmation;
  assert.equal(failure.state, "failed");
  assert.match(failure.error, /401/);
  assert.equal((await guest("/orders/" + id)).data.confirmation, undefined);
  const retry = "/admin/orders/" + id + "/retry-email";
  assert.equal((await guest(retry, {})).status, 403);
  assert.equal((await admin(retry, {})).status, 200);
  assert.equal((await admin(retry, {})).status, 409);
  status = 201;
  assert.equal(await processOrderEmail(db), true);
  assert.equal((await read()).confirmation.state, "accepted");
  assert.equal((await guest("/orders", request)).data.id, id);
  assert.equal(await processOrderEmail(db), false);
  assert.equal((await admin(retry, {})).status, 409);
  const cancelled = await guest("/orders", {
    ...request,
    requestId: randomUUID(),
  });
  await admin(
    "/admin/orders/" + cancelled.data.id,
    { stage: "Annulée" },
    "PATCH",
  );
  assert.equal(await processOrderEmail(db), false);
  assert.equal(messages.length, 3);
});
