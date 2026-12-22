import { URLSearchParams } from "node:url";
import { log } from "node:console";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { createServer } from "vite";
const vite = await createServer({
  configFile: false,
  server: { ws: false, middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
});
try {
  const { catalog } = await vite.ssrLoadModule("/src/services/index.ts");
  const { discover } = await vite.ssrLoadModule("/src/services/discovery.ts");
  const products = catalog.list().data;
  assert.deepEqual(
    products.map((p) => p.slug),
    [
      "personnalisation",
      "dashboard-premium",
      "interieur-magic",
      "renovateur-premium",
    ],
  );
  for (const field of ["slug", "id", "sku"])
    assert.equal(new Set(products.map((p) => p[field])).size, products.length);
  for (const c of catalog.categories)
    assert.equal(
      catalog.list(c.slug).data.length,
      { parfums: 1, nettoyage: 2, exterieur: 1 }[c.slug] ?? 0,
    );
  const variants = products.flatMap((p) => p.variants);
  assert.equal(new Set(variants.map((v) => v.id)).size, variants.length);
  for (const p of products) {
    assert.equal(p.available, p.stock > 0);
    assert.equal(
      p.stock,
      p.variants.reduce((n, v) => n + v.stock, 0),
    );
    assert.ok(p.images.length >= 1);
    for (const path of p.images) assert.ok(existsSync("public" + path), path);
    for (const v of p.variants) assert.equal(v.available, v.stock > 0);
  }
  const query = (s) => discover(new URLSearchParams(s));
  assert.deepEqual(
    query("q=nettoyant+interieur&stock=1&option=Volume:250+ml").items,
    [],
  );
  assert.equal(
    query("q=Renovateur").items[0].product.slug,
    "renovateur-premium",
  );
  assert.equal(
    query("q=dashboard&min=20").items[0].variant.id,
    "dashboard-premium-0",
  );
  assert.equal(query("categorie=kits").total, 0);
  assert.equal(query("categorie=parfums&stock=1").total, 1);
  assert.equal(query("tri=recent").items[0].product.slug, "personnalisation");
  const sorted = query("tri=1").items;
  assert.equal(new Set(sorted.map((x) => x.product.id)).size, products.length);
  assert.ok(
    sorted.every(
      (item, i) => !i || sorted[i - 1].variant.price <= item.variant.price,
    ),
  );
  const memory = new Map();
  Object.defineProperty(globalThis, "window", {
    value: {
      localStorage: {
        getItem: (key) => memory.get(key) ?? null,
        setItem: (key, value) => memory.set(key, value),
        removeItem: (key) => memory.delete(key),
      },
    },
  });
  const { useStore } = await vite.ssrLoadModule("/src/store/index.ts");
  const { change, complete, add, apply, clear, toggle } = useStore.getState();
  const { pricing, checkoutItems } = await vite.ssrLoadModule(
    "/src/services/cart.ts",
  );
  const { mockOrders } = await vite.ssrLoadModule("/src/services/orders.ts");
  const { mockAuth } = await vite.ssrLoadModule("/src/services/auth.ts");
  const { checkoutSchema } = await vite.ssrLoadModule("/src/services/forms.ts");
  const state = useStore.getState;
  const checkout = {
    email: "test@example.com",
    firstName: "Test",
    lastName: "Guest",
    phone: "+216 20 000 000",
    governorate: "Tunis",
    city: "Tunis",
    street: "10 rue Exemple",
    postalCode: "1000",
    instructions: "test instructions",
    delivery: "standard",
    payment: "cash",
  };
  for (const [key, value] of Object.entries({
    email: "bad",
    firstName: " ",
    phone: "123",
    postalCode: "1",
    street: "a",
    governorate: "",
    payment: "card",
    delivery: "unknown",
  }))
    assert.equal(
      checkoutSchema.safeParse({ ...checkout, [key]: value }).success,
      false,
    );
  assert.equal(pricing([]).total, 0);
  const request = { items: [], checkout, code: "", requestId: "empty" };
  await assert.rejects(mockOrders.create(request));
  assert.deepEqual(
    checkoutItems(new URLSearchParams("achat=net250&quantite=1"), []),
    [],
  );
  assert.deepEqual(
    checkoutItems(
      new URLSearchParams("achat=renovateur-premium-0&quantite=21"),
      [],
    ),
    [],
  );
  toggle("interieur-magic");
  add("net250", 1, true);
  assert.equal(state().items.length, 0);
  assert.equal(state().overlay, null);
  assert.equal(state().favorites.length, 1);
  add("interieur-magic-0", 1, true);
  assert.equal(state().overlay, "cart");
  assert.equal(state().favorites.length, 0);
  assert.equal(pricing(state().items).total, 35);
  clear();
  add("renovateur-premium-0", 20);
  change("renovateur-premium-0", 1);
  assert.equal(state().items[0].quantity, 20);
  add("dashboard-premium-0", 1);
  assert.equal(state().items.length, 2);
  change("dashboard-premium-0", -1);
  assert.equal(state().items.length, 1);
  assert.equal(apply("incorrect"), false);
  assert.equal(apply(" nafas10 "), true);
  assert.deepEqual(pricing(state().items, state().coupon), {
    subtotal: 580,
    discount: 58,
    shipping: 0,
    total: 522,
    code: "NAFAS10",
  });
  assert.equal(pricing(state().items, state().coupon, "express").total, 537);
  const payload = {
    items: state().items,
    checkout,
    code: state().coupon,
    requestId: "guest",
  };
  await assert.rejects(
    mockOrders.create({
      ...payload,
      items: [{ ...payload.items[0], quantity: 21 }],
    }),
  );
  await assert.rejects(
    mockOrders.create({
      ...payload,
      checkout: { ...checkout, email: "invalid" },
    }),
  );
  assert.equal(state().items.length, 1);
  const [first, repeat] = await Promise.all([
    mockOrders.create(payload),
    mockOrders.create(payload),
  ]);
  assert.equal(first.id, repeat.id);
  complete(first);
  complete(repeat);
  assert.equal(state().orders.length, 1);
  assert.equal(state().items.length, 0);
  assert.equal(state().coupon, "");
  add("dashboard-premium-0", 1);
  const credentials = { email: checkout.email, password: "demo-only-987" };
  const user = await mockAuth.register({
    ...credentials,
    firstName: "Test",
    lastName: "Guest",
    phone: checkout.phone,
  });
  await mockAuth.logout();
  await assert.rejects(
    mockAuth.login({ ...credentials, password: "incorrect" }),
  );
  await mockAuth.reset({ ...credentials, password: "demo-changed" });
  assert.equal(
    (await mockAuth.login({ ...credentials, password: "demo-changed" })).id,
    user.id,
  );
  const direct = await mockOrders.create({
    ...payload,
    owner: user.id,
    requestId: "direct",
    checkout: { ...checkout, payment: "online" },
  });
  complete(direct, true);
  assert.equal(state().items[0].variantId, "dashboard-premium-0");
  assert.equal((await mockOrders.list(user.id)).length, 1);
  assert.equal((await mockOrders.list()).length, 1);
  assert.equal(await mockOrders.get(direct.id), undefined);
  const saved = memory.get("nafas-v1");
  for (const value of [
    checkout.email,
    checkout.phone,
    checkout.street,
    checkout.instructions,
    credentials.password,
    "demo-changed",
    "password",
    "token",
  ])
    assert.ok(!saved.includes(value));
  await useStore.persist.rehydrate();
  assert.equal(
    state().items[0].productId,
    catalog.owner("dashboard-premium-0").id,
  );
  assert.equal(state().overlay, null);
  log(
    products.length +
      " products, " +
      variants.length +
      " variants. Catalog, basket, wishlist, checkout, privacy and mock account checks passed.",
  );
} finally {
  await vite.close();
}
