import { Buffer } from "node:buffer";
import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
const widths = [320, 375, 390, 768, 1024, 1440, 1920];
async function fits(page: Page) {
  await page.evaluate(() => document.fonts.ready);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - innerWidth,
    ),
    page.url(),
  ).toBeLessThanOrEqual(0);
  for (const el of await page
    .locator(
      "dialog[open], .buy-row:visible,.checkout-summary:visible, .results-grid:visible,.customer:visible",
    )
    .all()) {
    expect(
      await el.evaluate((n) => n.scrollWidth - n.clientWidth),
      page.url(),
    ).toBeLessThanOrEqual(1);
  }
}
for (const width of widths)
  test("Storefront at " + width, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: width < 500 ? 812 : 950 });
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto("/");
    await expect(page.locator("h1")).toBeVisible();
    await fits(page);
    await page.screenshot({ path: testInfo.outputPath("home.png") });
    if (width < 1024) {
      await page.getByRole("button", { name: "Menu", exact: true }).click();
      const menu = page.getByRole("dialog");
      await menu.getByText("Habitacle").click();
      await menu.getByRole("link", { name: "Entretien intérieur" }).click();
      await expect(menu).toHaveCount(0);
    } else {
      const button = page.getByRole("button", {
        name: "Boutique",
        exact: true,
      });
      await button.hover();
      const group = page.locator(".mega");
      await expect(group).toBeVisible();
      await group.getByRole("link", { name: "Tous les produits" }).hover();
      await expect(group).toBeVisible();
      await group
        .getByRole("link", { name: "Entretien intérieur", exact: true })
        .click();
    }
    await expect(page.locator(".results-grid article")).toHaveCount(2);
    await fits(page);
    await page
      .getByRole("heading", { name: "Dashboard Premium", exact: true })
      .click();
    await page.getByRole("radio", { name: /Vanille/ }).click();
    await expect(page.getByRole("radio", { name: /Vanille/ })).toBeChecked();
    await expect(page).toHaveURL(/variante=dashboard-premium-2/);
    await fits(page);
    await page.screenshot({ path: testInfo.outputPath("product.png") });
    await page.locator(".buy-row .button").click();
    const drawer = page.getByRole("dialog");
    await expect(drawer).toContainText("24,000");
    await fits(page);
    await drawer.getByText("Passer la commande").click();
    await expect(page.locator(".customer")).toBeVisible();
    await fits(page);
    await page.screenshot({
      path: testInfo.outputPath("checkout.png"),
      fullPage: true,
    });
    await page.getByRole("button", { name: /Confirmer/ }).click();
    await expect(page.locator(".issue")).toHaveCount(8);
    await fits(page);
    expect(errors).toEqual([]);
  });
test("keyboard, dropdown dismissal, search, persistent shell and history", async ({
  page,
}) => {
  await page.goto("/");
  const shell = await page.locator("header").elementHandle();
  const button = page.getByRole("button", { name: "Collections", exact: true });
  await button.press("ArrowDown");
  await expect(page.locator(".mega a").first()).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(button).toBeFocused();
  await button.press("Enter");
  await page.mouse.click(1100, 540);
  await expect(page.locator(".mega")).toHaveCount(0);
  await page.getByRole("button", { name: "Rechercher", exact: true }).click();
  const search = page.getByRole("combobox");
  await expect(search).toBeFocused();
  await search.fill("renovateur");
  await expect(page.getByRole("option").first()).toContainText("Rénovateur");
  await search.press("ArrowDown");
  await search.press("Enter");
  await expect(page).toHaveURL(/nafas\/renovateur-premium/);
  await page.goBack();
  await expect(page.locator(".hero")).toBeVisible();
  await page.goForward();
  await expect(page.locator(".range-detail")).toBeVisible();
  expect(await shell?.evaluate((el) => el.isConnected)).toBe(true);
  expect(await page.locator('script[type="application/ld+json"]').count()).toBe(
    1,
  );
});
test("collection history retains options and scroll", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 650 });
  await page.goto("/collections/nettoyage");
  await page.getByLabel("En stock", { exact: true }).click();
  await expect(page.getByLabel("En stock", { exact: true })).toBeChecked();
  await page.getByLabel("Trier par", { exact: true }).selectOption("1");
  await expect(page).toHaveURL(/stock=1.*tri=1/);
  await page.mouse.move(550, 520);
  const before = await page.evaluate(() => scrollY);
  await page.mouse.wheel(0, 300);
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(before + 300);
  const y = await page.evaluate(() => scrollY);
  await page.getByRole("heading", { name: "Dashboard Premium" }).click();
  await expect(page.locator(".range-detail")).toBeVisible();
  await page.goBack();
  await expect(page.getByLabel("En stock", { exact: true })).toBeChecked();
  await expect(page.getByLabel("Trier par", { exact: true })).toHaveValue("1");
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(y);
});
test("wishlist persists, cart restores focus and checkout creates one receipt", async ({
  page,
}) => {
  await page.goto("/nafas/dashboard-premium");
  await page.locator(".range-detail [aria-pressed]").click();
  await page.reload();
  await expect(page.locator(".range-detail [aria-pressed]")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.locator(".buy-row .button").click();
  await page.keyboard.press("Escape");
  await expect(page.locator(".buy-row .button")).toBeFocused();
  await page.locator("[data-bag]").click();
  await page.getByLabel("Code promotionnel").fill("NAFAS10");
  await page.getByRole("button", { name: "Appliquer" }).click();
  await page.getByText("Passer la commande").click();
  const data = {
    "E-mail": "test@example.com",
    Prénom: "Leila",
    Nom: "Test",
    Téléphone: "20000000",
    Ville: "Tunis",
    "Code postal": "1000",
    "Adresse complète": "12 rue Exemple",
  };
  for (const [name, value] of Object.entries(data))
    await page.getByLabel(name, { exact: true }).fill(value);
  await page.getByLabel("Gouvernorat").selectOption("Tunis");
  await page.getByRole("button", { name: /Confirmer/ }).click();
  await expect(page.locator(".order-view")).toContainText("29,600");
  await expect(page).toHaveURL(/order-confirmation\/NF-/);
  await page.getByRole("link", { name: "Mes commandes" }).click();
  await expect(page.locator(".order-link")).toHaveCount(1);
  await expect(page.locator("[data-bag]")).toHaveAccessibleName("Panier, 0");
});
test("route and accessibility audit", async ({ page }) => {
  const issues: string[] = [];
  for (const path of [
    "/",
    "/shop",
    "/collections/kits",
    "/nafas/interieur-magic",
    "/wishlist",
    "/cart",
    "/checkout",
    "/search?q=cuir",
    "/login",
    "/register",
    "/forgot-password",
    "/account",
    "/account/profile",
    "/account/addresses",
    "/account/orders",
    "/about",
    "/nafas/personnalisation",
    "/nafas/dashboard-premium",
    "/contact",
    "/404",
    "/admin",
    "/admin/products",
    "/admin/products/new",
    "/admin/orders",
    "/admin/shipping",
    "/admin/coupons",
    "/infos/mentions",
    "/infos/confidentialite",
    "/infos/livraison",
  ]) {
    await page.goto(path);
    await page.locator("main").waitFor();
    await fits(page);
    await expect(page).toHaveTitle(/NAFAS/);
    const audit = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    for (const rule of audit.violations)
      issues.push(
        path +
          " " +
          rule.id +
          " " +
          rule.nodes[0].target.join(" ") +
          " " +
          rule.nodes[0].failureSummary?.slice(0, 170),
      );
  }
  expect(issues).toEqual([]);
});
test("keyboard entry, demo account, address and logout", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/register");
  await page.locator("main form").waitFor();
  await page.keyboard.press("Tab");
  await expect(page.locator(".skip")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("main")).toBeFocused();
  for (const [name, value] of Object.entries({
    "E-mail": "example@example.com",
    Prénom: "Amel",
    Nom: "Exemple",
    Téléphone: "20000000",
    "Nouveau mot de passe": "TestOnly123",
  }))
    await page.getByLabel(name, { exact: true }).fill(value);
  await page.getByRole("button", { name: "Créer mon compte" }).click();
  await expect(page.getByText("Bonjour, Amel")).toBeVisible();
  const nav = page.locator(".account-grid nav");
  await nav.getByText("Mon profil").click();
  await expect(page.getByLabel("Prénom")).toHaveValue("Amel");
  await nav.getByText("Mes adresses").click();
  await page.getByLabel("Gouvernorat").selectOption("Tunis");
  await page.getByLabel("Ville").fill("Tunis");
  await page.getByLabel("Code postal").fill("1000");
  await page.getByLabel("Adresse complète").fill("7 rue Exemple");
  await page.getByRole("button", { name: "Enregistrer l’adresse" }).click();
  await expect(page.locator(".address-row")).toContainText("7 rue Exemple");
  await nav.getByText("Se déconnecter").click();
  await expect(page).toHaveURL(/\/login$/);
  const storage = await page.evaluate(() => JSON.stringify(localStorage));
  for (const value of ["example@example.com", "TestOnly123", "7 rue Exemple"])
    expect(storage).not.toContain(value);
});
test("variant metadata follows navigation and clears outside product pages", async ({
  page,
}) => {
  await page.goto("/nafas/dashboard-premium?variante=dashboard-premium-2");
  const product = page.locator('script[type="application/ld+json"]');
  await expect(product).toHaveCount(1);
  expect(JSON.parse(await product.innerText())).toMatchObject({
    "@type": "Product",
    offers: { price: "24.000", priceCurrency: "TND" },
  });
  await page.locator("header .brand").click();
  await expect(product).toHaveCount(0);
  await expect(page.locator("main")).toBeFocused();
  await page.goto("/contact");
  await page.getByLabel("Nom", { exact: true }).fill("Exemple");
  await page
    .getByLabel("Adresse e-mail", { exact: true })
    .fill("test@example.com");
  await page
    .getByLabel("Message", { exact: true })
    .fill("Quel format choisir ?");
  await page.getByRole("button", { name: "Vérifier le message" }).click();
  await expect(page.locator("main [role=status]")).toContainText("validé");
});
test("missing product module offers an explicit recovery", async ({ page }) => {
  const pattern = "**/assets/Range-*.js";
  await page.route(pattern, (route) => route.abort());
  await page.goto("/nafas/dashboard-premium");
  await expect(
    page.getByRole("heading", { name: "Page indisponible" }),
  ).toBeVisible();
  await page.unroute(pattern);
  await page.getByRole("button", { name: "Recharger la page" }).click();
  await expect(page.locator(".range-detail")).toBeVisible();
});
test("NAFAS custom request, contact and range search", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.setViewportSize({ width: 320, height: 812 });
  await page.goto("/");
  await page.getByText("Créer mon modèle").click();
  await page.getByLabel("Forme souhaitée").selectOption("Rectangulaire");
  await page.getByLabel("Quantité souhaitée").fill("125");
  await page.getByLabel(/Votre projet/).fill("Logo du salon");
  await page
    .locator(".designer input[type=file]")
    .setInputFiles("public/nafas.png");
  await page.getByRole("button", { name: /Ajouter au panier/ }).click();
  const bag = page.getByRole("dialog");
  await expect(bag).toContainText("Rectangulaire");
  await expect(bag).toContainText("Logo du salon");
  await fits(page);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Rechercher", exact: true }).click();
  await page.getByRole("combobox", { name: "Rechercher" }).fill("dashboard");
  await page.getByRole("option", { name: /Dashboard Premium/ }).click();
  await expect(page.locator("h1")).toHaveText("Dashboard Premium");
  await fits(page);
  await page.goto("/contact");
  await expect(page.locator('a[href^="tel:"]')).toHaveAttribute(
    "href",
    "tel:+21692919865",
  );
  await fits(page);
});
test("Freshener artwork stays independent across faces and cut changes", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 1038, height: 909 });
  await page.goto("/nafas/personnalisation");
  const preview = page.locator(".designer canvas");
  await expect(preview).toBeVisible();
  const fingerprint = () =>
    preview.evaluate((c: HTMLCanvasElement) => c.toDataURL().slice(-18000));
  await page.screenshot({ path: info.outputPath("designer.png") });
  const upload = page.locator(".designer input[type=file]");
  await upload.setInputFiles("public/nafas/dashboard.jpg");
  await expect(page.getByText("Remplacer le recto")).toBeVisible();
  const front = await fingerprint();
  await page.getByRole("button", { name: /^Verso/ }).click();
  await upload.setInputFiles("public/nafas/magic.jpg");
  await expect(page.getByText("Remplacer le verso")).toBeVisible();
  const fitImage = page.getByLabel(/Afficher l’image entière/);
  await fitImage.check();
  await expect(fitImage).toBeChecked();
  const back = await fingerprint();
  expect(back).not.toBe(front);
  await page.getByLabel("Zoom", { exact: true }).press("ArrowRight");
  await preview.press("ArrowDown");
  await page.getByRole("button", { name: /^Recto/ }).click();
  await expect(fitImage).not.toBeChecked();
  await expect.poll(fingerprint).toBe(front);
  const shape = page.getByLabel("Forme souhaitée");
  await expect(shape.locator("option")).toHaveText(["Ronde", "Rectangulaire"]);
  await shape.selectOption("Rectangulaire");
  await expect.poll(fingerprint).not.toBe(front);
  await page.setViewportSize({ width: 320, height: 812 });
  await fits(page);
  await page.screenshot({ path: info.outputPath("artwork.png") });
  const download = page.waitForEvent("download");
  await page.getByText("Télécharger l’aperçu PNG").click();
  expect((await download).suggestedFilename()).toBe("NAFAS-Recto-Verso.png");
  await page.getByLabel("Supprimer le recto").click();
  await expect(page.getByText("Importer le recto")).toBeVisible();
  await upload.setInputFiles({
    name: "bad.png",
    mimeType: "image/png",
    buffer: Buffer.from("broken"),
  });
  await expect(page.getByRole("alert")).toContainText("illisible");
  await page.getByRole("button", { name: /^Verso/ }).click();
  await expect(page.getByText("Remplacer le verso")).toBeVisible();
});
test("two independent designs and cleaner survive cart reload, checkout and order history", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 1038, height: 909 });
  await page.goto("/nafas/personnalisation");
  const add = page.getByRole("button", { name: /^Ajouter au panier/ }).first();
  const qty = page.getByLabel("Quantité souhaitée");
  await expect(qty).toHaveValue("30");
  await qty.fill("29");
  await expect(add).toBeDisabled();
  await qty.fill("30");
  await add.click();
  await expect(page.getByRole("alert")).toContainText("Importez");
  const file = page.locator(".designer input[type=file]");
  await file.setInputFiles("public/nafas.png");
  await page.getByRole("button", { name: "Verso" }).click();
  await file.setInputFiles("public/nafas/magic.jpg");
  await page.getByLabel(/Votre projet/).fill("Club photo");
  await page.getByRole("radio", { name: "Vanille" }).click();
  await page.screenshot({ path: info.outputPath("design.png") });
  await add.click();
  const bag = page.getByRole("dialog");
  await expect(bag.getByLabel(/Réduire/).first()).toBeDisabled();
  await expect(bag.locator(".line-art img")).toHaveCount(2);
  await page.keyboard.press("Escape");
  await file.setInputFiles("public/nafas/renovateur.jpg");
  await page.getByLabel(/Votre projet/).fill("Club auto");
  await add.click();
  await expect(bag.locator(".bag-item")).toHaveCount(2);
  await bag
    .getByLabel(/Augmenter/)
    .last()
    .click();
  await expect(bag.locator("output")).toHaveText(["30", "31"]);
  await page.keyboard.press("Escape");
  await page
    .getByRole("link", { name: "Dashboard Premium", exact: true })
    .click();
  await page.locator(".buy-row .button").click();
  await bag.getByText("Voir le panier").click();
  await expect(page).toHaveURL(/\/cart$/);
  await page.reload();
  await expect(page.locator(".line-art img")).toHaveCount(4);
  await expect(page.locator(".bag-item")).toHaveCount(3);
  await expect(page.locator(".bag")).toContainText("Club photo");
  await page.getByText("Passer la commande").click();
  await expect(page.locator(".receipt")).toContainText("Club auto");
  await expect(page.locator(".receipt img[alt=Recto]")).toHaveCount(2);
  const data = {
    "E-mail": "test@example.com",
    Prénom: "Leila",
    Nom: "Test",
    Téléphone: "20000000",
    Ville: "Tunis",
    "Code postal": "1000",
    "Adresse complète": "12 rue Exemple",
  };
  for (const [name, value] of Object.entries(data))
    await page.getByLabel(name, { exact: true }).fill(value);
  await page.getByLabel("Gouvernorat").selectOption("Tunis");
  await page.getByRole("button", { name: /Confirmer/ }).click();
  await expect(page.locator(".order-view")).toContainText("512,000");
  await page.getByText("Voir dans l’administration").click();
  const admin = page.locator(".admin");
  for (const text of [
    "12 rue Exemple",
    "test@example.com",
    "20000000",
    "Club photo",
    "Club auto",
  ])
    await expect(admin).toContainText(text);
  for (const side of ["Recto", "Verso"])
    await expect(admin.getByAltText("Original " + side)).toHaveCount(2);
  await admin.getByLabel("Agrandir Recto").first().click();
  await expect(page.getByRole("dialog")).toContainText("Aperçu du cadrage");
  await page.keyboard.press("Escape");
  const download = page.waitForEvent("download");
  await admin.getByText("Original", { exact: true }).first().click();
  expect((await download).suggestedFilename()).toBe("nafas.png");
  await page.getByLabel("Statut de la commande").selectOption("En préparation");
  const detail = page.url();
  await page.screenshot({ path: info.outputPath("order.png"), fullPage: true });
  await page.goBack();
  await expect(page.locator(".order-view")).toContainText("En préparation");
  await page.reload();
  await expect(page.locator(".line-art img")).toHaveCount(4);
  await page.getByRole("link", { name: "Mes commandes" }).click();
  await page.locator(".order-link").click();
  await expect(page.locator(".order-view")).toContainText("Club photo");
  await expect(page.locator(".order-view")).toContainText("Vanille");
  expect(
    await page.evaluate(() => localStorage.getItem("nafas-v1")),
  ).not.toContain("Club photo");
  await page.setViewportSize({ width: 375, height: 820 });
  await page.goto(detail);
  await expect(admin).toContainText("Coordonnées indisponibles");
  await expect(admin.getByAltText("Original Verso")).toHaveCount(2);
  await expect(page.getByLabel("Statut de la commande")).toHaveValue(
    "En préparation",
  );
  await fits(page);
});
