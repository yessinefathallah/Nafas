import { seedDiscounts } from "../coupons.js";
import { couponStatus } from "../../front/src/config/coupons.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { fixture, checkout, profile } from "./helpers.js";
test("registration, sessions, private profile, shop, admin and atomic checkout", async (t) => {
  const { db, agent, base } = await fixture(t);
  const guest = agent(),
    manager = agent(),
    other = agent();
  await guest("/auth/me");
  await other("/auth/me");
  const user = { ...profile, password: randomUUID(), role: "admin" };
  const registered = await manager("/auth/register", user);
  assert.equal(registered.data.role, "customer");
  assert.equal(registered.data.digest, undefined);
  assert.equal((await manager("/admin/orders")).status, 403);
  assert.equal(
    (await manager("/auth/reset", { ...user, token: "x".repeat(64) })).status,
    400,
  );
  assert.equal(
    (await fetch(base + "/api/auth/register", { method: "POST" })).status,
    403,
  );
  const address = await manager("/addresses", checkout);
  assert.equal((await manager("/addresses")).data[0].id, address.data.id);
  assert.equal((await other("/addresses")).status, 401);
  await manager("/auth/logout", {});
  assert.equal((await manager("/auth/me")).data, null);
  await db
    .collection("users")
    .updateOne({ _id: registered.data.id }, { $set: { role: "admin" } });
  assert.equal((await manager("/auth/login", user)).data.role, "admin");
  const p = (await guest("/products/interieur-magic")).data;
  const item = { productId: p.id, variantId: p.variants[0].id, quantity: 1 };
  assert.equal((await guest("/cart/items", item)).data.total, 35);
  assert.equal(
    (await guest("/wishlist/items", { productId: p.id })).data[0].productId,
    p.id,
  );
  const payload = {
    checkout,
    requestId: randomUUID(),
    items: [item],
    expectedTotal: 32.3,
    code: "NAFAS10",
  };
  assert.equal(
    (await guest("/orders", { ...payload, expectedTotal: 1 })).status,
    409,
  );
  assert.equal((await guest("/cart")).data.items.length, 1);
  const [a, b] = await Promise.all([
    guest("/orders", payload),
    guest("/orders", payload),
  ]);
  assert.equal(a.status, 200, JSON.stringify(a));
  assert.equal(a.data.id, b.data.id);
  assert.equal(a.data.total, 32.3);
  assert.equal(a.data.customer, undefined);
  assert.equal((await other("/orders/" + a.data.id)).status, 404);
  assert.equal(
    (await manager("/admin/orders")).data[0].customer.street,
    checkout.street,
  );
  assert.equal((await guest("/cart")).data.items.length, 0);
  assert.equal((await guest("/products/" + p.slug)).data.stock, p.stock - 1);
  assert.equal((await manager("/admin/products", p)).status, 409);
  const stage = "/admin/orders/" + a.data.id;
  assert.equal((await guest(stage, { stage: "Livrée" }, "PATCH")).status, 403);
  for (let i = 0; i < 2; i++)
    assert.equal(
      (await manager(stage, { stage: "Annulée" }, "PATCH")).status,
      200,
    );
  assert.equal((await guest("/products/" + p.slug)).data.stock, p.stock);
  const simulation = await guest("/orders", {
    ...payload,
    requestId: randomUUID(),
    checkout: { ...checkout, payment: "online" },
  });
  assert.equal(simulation.data.status, "simulation");
  assert.equal((await guest("/products/" + p.slug)).data.stock, p.stock);
  assert.equal(
    (
      await manager(
        "/admin/orders/" + simulation.data.id,
        { stage: "Expédiée" },
        "PATCH",
      )
    ).status,
    409,
  );
  const attempts = await Promise.all(
    [guest, other].map((send) =>
      send("/orders", {
        ...payload,
        requestId: randomUUID(),
        code: "",
        items: [{ ...item, quantity: 25 }],
        expectedTotal: 675,
      }),
    ),
  );
  assert.deepEqual(attempts.map((r) => r.status).sort(), [200, 409]);
  assert.equal((await guest("/products/" + p.slug)).data.stock, 0);
  await guest("/contact", {
    name: "Test",
    email: profile.email,
    subject: "Test",
    message: "Bonjour",
  });
  await guest("/newsletter", { email: profile.email });
  assert.equal((await manager("/admin/messages")).data.length, 1);
  assert.equal((await manager("/admin/newsletter")).data.length, 1);
});

test("custom minimum and shipping rates are enforced on the server", async (t) => {
  const { db, agent } = await fixture(t);
  const guest = agent(),
    manager = agent();
  await guest("/auth/me");
  const user = await manager("/auth/register", {
    ...profile,
    password: randomUUID(),
  });
  await db
    .collection("users")
    .updateOne({ _id: user.data.id }, { $set: { role: "admin" } });
  const custom = {
    productId: "nafas-personnalisation",
    variantId: "personnalisation-0",
    quantity: 29,
    customization: { id: randomUUID(), shape: "Ronde", sides: ["Recto"] },
  };
  const rejected = await guest("/cart/items", custom);
  assert.equal(rejected.status, 409);
  assert.match(rejected.error, /30/);
  const order = {
    items: [custom],
    requestId: randomUUID(),
    checkout,
    expectedTotal: 232,
    code: "",
  };
  assert.match((await guest("/orders", order)).error, /30/);
  const rates = {
    standard: 6.5,
    express: 11,
    freeEnabled: true,
    freeFrom: 27,
    showProgress: false,
  };
  const path = "/admin/shipping";
  assert.equal((await guest(path, rates, "PATCH")).status, 403);
  assert.equal(
    (await manager(path, { ...rates, express: -1 }, "PATCH")).status,
    400,
  );
  assert.equal((await manager(path, rates, "PATCH")).status, 200);
  assert.deepEqual((await guest("/shipping")).data, rates);
  const item = {
    productId: "nafas-interieur-magic",
    variantId: "interieur-magic-0",
    quantity: 1,
  };
  assert.equal((await guest("/cart/items", item)).data.shipping, 0);
  const discounted = {
    ...order,
    items: [item],
    code: "NAFAS10",
    expectedTotal: 30.8,
  };
  const saved = await guest("/orders", discounted);
  assert.equal(saved.data.shipping, 6.5);
  await manager(path, { ...rates, freeEnabled: false, standard: 9 }, "PATCH");
  assert.equal((await guest("/orders/" + saved.data.id)).data.shipping, 6.5);
  assert.equal((await guest("/cart/items", item)).data.shipping, 9);
  assert.equal(
    (await guest("/orders", { ...discounted, requestId: randomUUID() })).status,
    409,
  );
});
test("admin coupons, saved carts, server pricing and historical discounts", async (t) => {
  const { db, agent } = await fixture(t);
  const guest = agent(),
    manager = agent();
  await guest("/auth/me");
  const user = await manager("/auth/register", {
    ...profile,
    password: randomUUID(),
  });
  await db
    .collection("users")
    .updateOne({ _id: user.data.id }, { $set: { role: "admin" } });
  const path = "/admin/coupons",
    coupon = { code: "  launch-15  ", percent: 12.5, active: true };
  assert.equal((await guest(path)).status, 403);
  assert.equal((await guest(path, coupon)).status, 403);
  for (const percent of [0, -1, 100.1, 0.001])
    assert.equal((await manager(path, { ...coupon, percent })).status, 400);
  assert.equal((await manager(path, coupon)).data.code, "LAUNCH-15");
  assert.equal(
    (await manager(path, { ...coupon, code: "LAUNCH-15" })).status,
    409,
  );
  const item = {
    productId: "nafas-interieur-magic",
    variantId: "interieur-magic-0",
    quantity: 1,
  };
  const cart = { items: [item], favorites: [], coupon: "Launch-15" };
  assert.equal(
    (await guest("/shopping", cart, "PATCH")).data.couponPercent,
    12.5,
  );
  assert.equal((await guest("/cart")).data.total, 31.625);
  const order = {
    items: [item],
    checkout,
    requestId: randomUUID(),
    code: "launch-15",
    expectedTotal: 31.625,
  };
  assert.equal(
    (await guest("/orders", { ...order, expectedTotal: 8, couponPercent: 100 }))
      .status,
    409,
  );
  const created = await guest("/orders", order);
  assert.equal(created.data.discount, 3.375);
  await guest("/shopping", cart, "PATCH");
  const edit = path + "/LAUNCH-15";
  assert.equal((await guest(edit, { active: false }, "PATCH")).status, 403);
  assert.equal((await manager(edit, { percent: 100 }, "PATCH")).status, 200);
  assert.equal((await guest("/cart")).data.total, 8);
  assert.equal((await manager(edit, { active: false }, "PATCH")).status, 200);
  assert.equal(
    (await guest("/coupons/validate", { code: order.code })).data,
    null,
  );
  assert.equal((await guest("/shopping")).data.coupon, "");
  assert.equal(
    (await guest("/orders", { ...order, requestId: randomUUID() })).status,
    409,
  );
  assert.equal((await guest("/orders/" + created.data.id)).data.total, 31.625);
});

test("expiration includes the last second of the Tunis calendar day", () => {
  const c = {
    active: true,
    expiresOn: "2030-02-01",
    usageLimit: null,
    uses: 0,
  };
  assert.equal(couponStatus(c, new Date("2030-02-01T22:59:59Z")), "Actif");
  assert.equal(couponStatus(c, new Date("2030-02-01T23:00:00Z")), "Expiré");
});
test("last coupon use is atomic, counted once and recovered from past orders", async (t) => {
  const { db, agent } = await fixture(t);
  const manager = agent(),
    guests = [agent(), agent()];
  const user = await manager("/auth/register", {
    ...profile,
    password: randomUUID(),
  });
  await db
    .collection("users")
    .updateOne({ _id: user.data.id }, { $set: { role: "admin" } });
  const path = "/admin/coupons",
    edit = path + "/LAST",
    code = "LAST";
  const fields = {
    code,
    percent: 10,
    active: true,
    usageLimit: 1,
    expiresOn: "2000-01-01",
  };
  for (const invalid of [
    { usageLimit: 0 },
    { usageLimit: 1.2 },
    { expiresOn: "2030-02-30" },
    { uses: 5 },
  ])
    assert.equal((await manager(path, { ...fields, ...invalid })).status, 400);
  assert.equal((await manager(path, fields)).data.uses, 0);
  const orders = await Promise.all(
    guests.map(async (guest, i) => {
      await guest("/auth/me");
      const p = (
        await guest(
          "/products/" + (i ? "dashboard-premium" : "interieur-magic"),
        )
      ).data;
      return {
        code,
        checkout,
        requestId: randomUUID(),
        items: [{ productId: p.id, variantId: p.variants[0].id, quantity: 1 }],
        expectedTotal: i ? 29.6 : 32.3,
      };
    }),
  );
  const guest = guests[0],
    order = orders[0];
  assert.equal((await guest("/coupons/validate", { code })).data, null);
  assert.equal((await guest("/orders", order)).status, 409);
  assert.equal(
    (await manager(edit, { expiresOn: "2099-12-31" }, "PATCH")).status,
    200,
  );
  assert.equal(
    (await guest("/coupons/validate", { code })).data.uses,
    undefined,
  );
  assert.equal(
    (await guest("/orders", { ...order, expectedTotal: 1 })).status,
    409,
  );
  assert.equal(
    (
      await guest("/orders", {
        ...order,
        requestId: randomUUID(),
        checkout: { ...checkout, payment: "online" },
      })
    ).status,
    200,
  );
  const count = async () =>
    (await manager(path)).data.find((c) => c.code === code).uses;
  assert.equal(await count(), 0);
  const results = await Promise.all(
    guests.map((g, i) => g("/orders", orders[i])),
  );
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
  const i = results.findIndex((r) => r.status === 200);
  assert.equal(
    (await guests[i]("/orders", orders[i])).data.id,
    results[i].data.id,
  );
  assert.equal(await count(), 1);
  assert.equal((await guest("/coupons/validate", { code })).data, null);
  assert.equal((await manager(edit, { uses: 0 }, "PATCH")).status, 400);
  assert.equal(
    (await manager(edit, { usageLimit: null, expiresOn: null }, "PATCH")).data
      .uses,
    1,
  );
  assert.equal((await guest("/coupons/validate", { code })).data.percent, 10);
  await db
    .collection("coupons")
    .updateOne({ _id: code }, { $unset: { uses: "" } });
  await seedDiscounts(db);
  assert.equal(await count(), 1);
});
