import test from "node:test";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  chromium,
  expect,
} from "../../front/node_modules/@playwright/test/index.mjs";
import { processOrderEmail } from "../orderEmail.js";
import { fixture, profile, checkout } from "./helpers.js";
test("live guest checkout and a separate administrator browser", async (t) => {
  const { base, db, agent, testUri } = await fixture(t);
  const browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
  });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 390, height: 840 } });
  const admin = await browser.newPage();
  for (const p of [page, admin]) {
    p.setDefaultTimeout(8000);
    p.on("console", (msg) => {
      if (msg.type() === "error") console.log(msg.text().slice(0, 190));
    });
    p.on("pageerror", (e) => console.log(e.message));
    p.on("response", (r) => {
      if (r.status() >= 400) console.log(r.status(), r.url());
    });
  }
  await page.goto(base + "/nafas/personnalisation");
  const upload = page.locator(".designer input[type=file]");
  await upload.setInputFiles("front/public/nafas.png");
  await page.getByRole("button", { name: "Verso" }).click();
  await upload.setInputFiles("front/public/nafas/magic.jpg");
  await page.getByLabel(/Votre projet/).fill("NAFAS test");
  await page
    .getByRole("button", { name: /^Ajouter au panier/ })
    .first()
    .click();
  await expect(page.locator(".line-art img")).toHaveCount(2);
  await page.getByText("Passer la commande").click();
  for (const [name, value] of Object.entries({
    "E-mail": profile.email,
    Prénom: "Leila",
    Nom: "Guest",
    Téléphone: "20000000",
    Ville: "Tunis",
    "Code postal": "1000",
    "Adresse complète": "12 rue Exemple",
  }))
    await page.getByLabel(name, { exact: true }).fill(value);
  await page.getByLabel("Gouvernorat").selectOption("Tunis");
  await page.getByRole("button", { name: /Confirmer/ }).click();
  await expect(page.locator(".order-view")).toContainText(
    "Commande enregistrée",
  );
  const id = page.url().split("/").pop();
  await page.reload();
  await expect(page.locator(".line-art img")).toHaveCount(2);
  const record = await db.collection("orders").findOne({ id });
  assert.equal(record.items[0].quantity, 30);
  assert.equal(record.shipping, 0);
  const img =
    base + "/api/designs/" + record.items[0].customization.id + "/Recto";
  assert.equal((await fetch(img)).status, 404);
  process.env.BREVO_API_KEY = "mock";
  process.env.MAIL_FROM = "sender@example.com";
  const mail = [];
  const original = globalThis.fetch;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (url.startsWith(base + "/api/")) return original(url, options);
    assert.equal(url, "https://api.brevo.com/v3/smtp/email");
    mail.push(JSON.parse(options.body));
    return Response.json({}, { status: mail.length === 1 ? 401 : 201 });
  });
  await processOrderEmail(db);
  assert.equal(mail.length, 1);
  assert.ok(mail[0].htmlContent.includes("NAFAS test"));
  assert.ok(mail[0].htmlContent.includes("Recto"));
  assert.ok(!mail[0].htmlContent.includes(record.items[0].customization.id));
  assert.deepEqual(mail[0].to, [{ email: profile.email }]);
  const password = randomUUID();
  const user = await agent()("/auth/register", { ...profile, password });
  execFileSync("npm", ["run", "admin", "--", user.data.id], {
    env: { ...process.env, MONGODB_URI: testUri },
  });
  await admin.goto(base + "/admin/orders/" + id);
  await admin.getByLabel("E-mail", { exact: true }).fill(profile.email);
  await admin.getByLabel("Mot de passe", { exact: true }).fill(password);
  await admin.getByRole("button", { name: "Se connecter" }).click();
  await expect(admin.locator(".admin")).toContainText("12 rue Exemple");
  await expect(admin.locator(".admin")).toContainText("NAFAS test");
  await expect(admin.getByText("Échec de l’envoi")).toBeVisible();
  await admin.getByRole("button", { name: "Réessayer l’envoi" }).click();
  await expect(admin.getByText("En attente d’envoi")).toBeVisible();
  await processOrderEmail(db);
  assert.equal(mail.length, 2);
  await admin.reload();
  await expect(
    admin.getByText("Envoi accepté par le service e-mail"),
  ).toBeVisible();
  for (const side of ["Recto", "Verso"]) {
    await expect(admin.getByAltText("Original " + side)).toBeVisible();
    await admin.getByLabel("Agrandir " + side).click();
    await expect
      .poll(() =>
        admin
          .getByAltText("Aperçu " + side)
          .evaluate((img) => img.naturalWidth),
      )
      .toBeGreaterThan(0);
    await admin.keyboard.press("Escape");
  }
  await admin
    .getByLabel("Statut de la commande")
    .selectOption("En préparation");
  await expect(admin.getByRole("status")).toContainText("enregistré");
  await page.reload();
  await expect(page.locator(".order-view")).toContainText("En préparation");
  assert(
    !JSON.stringify(await admin.evaluate(() => ({ ...localStorage }))).includes(
      "12 rue Exemple",
    ),
  );
  await admin.goto(base + "/admin/products/new");
  await admin.getByLabel("Nom du produit").fill("Nouveau produit");
  await admin.getByLabel("Référence SKU").fill("NAF-TEST");
  await admin.getByLabel("Description").fill("Exemple");
  await admin.getByLabel("Prix (TND)").fill("18.9");
  await admin.getByLabel("Stock", { exact: true }).fill("3");
  await admin
    .locator("input[type=file]")
    .setInputFiles("front/public/nafas/rond.jpg");
  await admin.getByRole("button", { name: "Enregistrer le produit" }).click();
  await expect(admin.locator("a.desk-row")).toHaveCount(5);
  await page.goto(base + "/shop");
  await expect(page.locator(".results-grid article")).toHaveCount(5);
  await admin.getByText("Nouveau produit").click();
  await admin.getByLabel("Stock", { exact: true }).fill("8");
  await admin.getByRole("button", { name: "Enregistrer le produit" }).click();
  await expect(
    admin.locator("a.desk-row").filter({ hasText: "Nouveau produit" }),
  ).toContainText("8 unités");
  await admin.getByText("Nouveau produit").click();
  await admin.getByText("Supprimer le produit").click();
  await admin.getByText("Confirmer la suppression").click();
  await expect(admin.locator("a.desk-row")).toHaveCount(4);

  await admin.getByRole("link", { name: "Livraison", exact: true }).click();
  await admin.getByLabel("Livraison standard (TND)").fill("6.5");
  await admin.getByLabel("Livraison express (TND)").fill("12");
  await admin.getByLabel("Montant minimum (TND)").fill("60");
  await admin.getByRole("button", { name: "Enregistrer", exact: true }).click();
  await expect(admin.getByRole("status")).toContainText("Tarifs enregistrés");
  await admin.reload();
  await expect(admin.getByLabel("Livraison standard (TND)")).toHaveValue("6.5");
  await admin.setViewportSize({ width: 375, height: 812 });
  assert.equal(
    await admin
      .locator("html")
      .evaluate((el) => el.scrollWidth > el.clientWidth),
    false,
  );
  await page.goto(base + "/nafas/interieur-magic");
  await page.locator(".buy-row .button").click();
  const bag = page.getByRole("dialog");
  await expect(bag).toContainText("6,500");
  await expect(bag).toContainText("33,000");
  await bag.getByText("Passer la commande").click();
  await expect(page.locator(".checkout-summary")).toContainText("33,500");
  await page.getByLabel(/Livraison express/).check();
  await expect(page.locator(".checkout-summary")).toContainText("39,000");

  await admin.getByRole("link", { name: "Codes promo" }).click();
  await admin.getByLabel("Code promotionnel").fill("printemps");
  await admin.getByLabel("Remise (%)").fill("12.5");
  await admin.getByLabel("Date d’expiration").fill("2099-06-30");
  await admin.getByLabel("Limite d’utilisations").fill("25");
  await admin.getByRole("button", { name: "Créer le code" }).click();
  await expect(admin.getByRole("status")).toContainText("PRINTEMPS");
  await admin.reload();
  await expect(admin.getByLabel("Modifier PRINTEMPS")).toBeVisible();
  assert.equal(
    await admin
      .locator("html")
      .evaluate((el) => el.scrollWidth > el.clientWidth),
    false,
  );
  await page.getByLabel("Code promotionnel").fill("printemps");
  await page.getByRole("button", { name: "Appliquer" }).click();
  await expect(page.locator(".checkout-summary")).toContainText("35,625");
  await page.reload();
  await expect(page.locator(".checkout-summary")).toContainText("30,125");
  await admin.getByLabel("Modifier PRINTEMPS").click();
  await expect(admin.getByLabel("Date d’expiration")).toHaveValue("2099-06-30");
  await expect(admin.getByLabel("Limite d’utilisations")).toHaveValue("25");
  await expect(admin.getByText("0 / 25 utilisations")).toBeVisible();
  await admin.getByLabel("Remise (%)").fill("20");
  await admin.getByRole("button", { name: "Enregistrer", exact: true }).click();
  await expect(admin.getByRole("status")).toContainText("20 %");
  await page.reload();
  await expect(page.locator(".checkout-summary")).toContainText("28,100");
  await admin.getByLabel("Désactiver PRINTEMPS").click();
  await expect(admin.getByRole("status")).toContainText("désactivé");
  await page.reload();
  await expect(page.locator(".checkout-summary")).toContainText("33,500");
});

test("admin manages a registered account on desktop and mobile", async (t) => {
  const { agent, db, base } = await fixture(t);
  const password = randomUUID();
  const owner = (await agent()("/auth/register", { ...profile, password }))
    .data;
  await db
    .collection("users")
    .updateOne({ _id: owner.id }, { $set: { role: "admin" } });
  const person = agent();
  await person("/auth/register", {
    ...profile,
    email: "client@example.com",
    firstName: "Amel",
    password: randomUUID(),
  });
  const order = await person("/orders", {
    items: [
      {
        productId: "nafas-interieur-magic",
        variantId: "interieur-magic-0",
        quantity: 1,
      },
    ],
    checkout,
    code: "",
    requestId: randomUUID(),
    expectedTotal: 35,
  });
  assert.equal(order.status, 200);
  const browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  page.setDefaultTimeout(7000);
  await page.goto(base + "/admin");
  await page.getByLabel("E-mail", { exact: true }).fill(profile.email);
  await page.getByLabel("Mot de passe", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await page.getByRole("link", { name: "Utilisateurs" }).click();
  await page.getByRole("button", { name: /vous/ }).click();
  await expect(page.getByText(/Votre accès est protégé/)).toBeVisible();
  await page.getByLabel("Rechercher un utilisateur").fill("Amel");
  await page.getByRole("button", { name: /Amel/ }).click();
  await expect(
    page.getByRole("link", { name: new RegExp(order.data.id) }),
  ).toBeVisible();
  await page.getByText("Nommer administrateur").click();
  await page.keyboard.press("Escape");
  await expect(page.getByText("Nommer administrateur")).toBeFocused();
  await page.setViewportSize({ width: 375, height: 812 });
  await page.getByText("Désactiver le compte").click();
  await page.getByRole("button", { name: "Confirmer" }).click();
  await expect(page.getByRole("status")).toContainText("Compte désactivé");
  await page.getByLabel("Filtrer les utilisateurs").selectOption("disabled");
  await expect(page.getByText("Réactiver le compte")).toBeVisible();
  assert.equal(
    await page
      .locator("html")
      .evaluate((el) => el.scrollWidth > el.clientWidth),
    false,
  );
  await page.getByText("Réactiver le compte").click();
  await page.getByRole("button", { name: "Confirmer" }).click();
  await expect(page.getByRole("status")).toContainText("Compte réactivé");
  await expect(page.getByText(/Aucun compte/)).toBeVisible();

  process.env.BREVO_API_KEY = "test";
  process.env.MAIL_FROM = "sender@example.com";
  let letter;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url, "https://api.brevo.com/v3/smtp/email");
    letter = JSON.parse(options.body);
    return Response.json({ messageId: "test" }, { status: 201 });
  });
  await page.getByLabel("Filtrer les utilisateurs").selectOption("active");
  await page.getByText("Envoyer un mot de passe temporaire").click();
  await page.getByRole("button", { name: "Confirmer" }).click();
  await expect(page.getByRole("status")).toContainText(
    "mot de passe temporaire accepté",
  );
  const client = await browser.newPage({
    viewport: { width: 375, height: 812 },
  });
  client.setDefaultTimeout(6000);
  await client.goto(base + "/login");
  await client.getByLabel("E-mail", { exact: true }).fill("client@example.com");
  await client
    .getByLabel("Mot de passe", { exact: true })
    .fill(letter.textContent.split("\n\n")[3]);
  await client.getByRole("button", { name: "Se connecter" }).click();
  const chosen = randomUUID();
  await client.getByLabel("Nouveau mot de passe", { exact: true }).fill(chosen);
  await client
    .getByRole("button", { name: "Modifier le mot de passe" })
    .click();
  await expect(client.getByRole("status")).toContainText(
    "Mot de passe modifié",
  );
  await client.getByLabel("Mot de passe", { exact: true }).fill(chosen);
  await client.getByRole("button", { name: "Se connecter" }).click();
  await expect(client).toHaveURL(base + "/account");
});
