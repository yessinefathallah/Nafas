import { test, expect } from "@playwright/test";
for (const width of [375, 1440])
  test("manage storefront inventory at " + width, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 910 });
    await page.goto("/admin");
    const rows = page.locator("a.desk-row");
    await expect(rows).toHaveCount(4);
    const fits = async () =>
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
    await fits();
    await page.screenshot({
      path: info.outputPath("dashboard.png"),
      fullPage: true,
    });
    const storefront = await page.context().newPage();
    await storefront.goto("/shop");
    await expect(storefront.locator(".results-grid article")).toHaveCount(4);
    await page.getByText("Ajouter un produit").click();
    await page.getByLabel("Nom du produit").fill("Produit test");
    await page.getByLabel("Référence SKU").fill("TEST-1");
    await page.getByLabel("Description").fill("Exemple");
    await page.getByLabel("Prix (TND)").fill("10");
    await page.getByLabel("Stock", { exact: true }).fill("5");
    await page
      .locator("input[type=file]")
      .setInputFiles("public/nafas/rectangle.jpg");
    await expect(page.getByAltText("Aperçu du produit")).toBeVisible();
    await fits();
    const save = page.getByRole("button", { name: "Enregistrer le produit" });
    await save.click();
    await expect(rows).toHaveCount(5);
    await expect(storefront.locator(".results-grid article")).toHaveCount(5);
    await storefront.close();
    await page.reload();
    await expect(rows).toHaveCount(5);
    await page.goto("/shop");
    await expect(page.locator(".results-grid article")).toHaveCount(5);
    await page.getByRole("heading", { name: "Produit test" }).click();
    await expect(page.locator("h1")).toHaveText("Produit test");
    await page.locator(".buy-row .button").click();
    await expect(page.locator(".bag-item")).toHaveCount(1);
    await page.goto("/admin/products");
    await page.getByLabel("Rechercher un produit").fill("TEST-1");
    await expect(rows).toHaveCount(1);
    await rows.click();
    await page.getByLabel("Stock", { exact: true }).fill("2");
    await page.getByLabel("Visibilité").selectOption("hidden");
    await save.click();
    const row = rows.filter({ hasText: "Produit test" });
    await expect(row).toContainText("Archivé");
    await expect(row).toContainText("2 unités");
    await page.goto("/shop");
    await expect(page.locator(".results-grid article")).toHaveCount(4);
    await page.goto("/admin/products");
    await row.click();
    await page.getByText("Supprimer le produit").click();
    await page.getByText("Confirmer la suppression").click();
    await expect(rows).toHaveCount(4);
  });
