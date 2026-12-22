import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { log } from "node:console";
const probe = readFileSync(
  "node_modules/web-vitals/dist/web-vitals.iife.js",
  "utf8",
);
for (const width of [390, 1440])
  test("local vitals " + width, async ({ browser }) => {
    const samples: Record<string, number>[] = [];
    for (let run = 0; run < 3; run++) {
      const context = await browser.newContext({
        viewport: { width, height: width === 390 ? 844 : 960 },
      });
      const page = await context.newPage();
      const cdp = await context.newCDPSession(page);
      await cdp.send("Network.enable");
      await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
      await cdp.send("Network.emulateNetworkConditions", {
        offline: false,
        latency: 40,
        downloadThroughput: 1250000,
        uploadThroughput: 625000,
      });
      await cdp.send("Emulation.setCPUThrottlingRate", {
        rate: width === 390 ? 4 : 1,
      });
      const sample: Record<string, number> = {};
      page.on("console", (msg) => {
        if (msg.text().startsWith("vital:")) {
          const [, name, value] = msg.text().split(":");
          sample[name] = Number(value);
        }
      });
      await page.addInitScript({
        content:
          probe +
          ';for(const fn of [webVitals.onLCP,webVitals.onCLS,webVitals.onINP])fn(m=>console.info("vital:"+m.name+":"+m.value),{reportAllChanges:true});',
      });
      await page.goto("/");
      await page
        .locator(".scene")
        .evaluate(async (img: HTMLImageElement) => img.decode());
      await page.evaluate(() => document.fonts.ready);
      await page.waitForLoadState("networkidle");
      await page
        .getByRole("button", { name: "Rechercher", exact: true })
        .click();
      await page
        .getByRole("combobox")
        .pressSequentially("dashboard", { delay: 60 });
      await page.getByRole("option").first().waitFor();
      await page.keyboard.press("Escape");
      await page.locator("[data-bag]").click();
      await page.getByRole("button", { name: "Fermer" }).click();
      await page.getByRole("link", { name: "Découvrir la collection" }).click();
      await expect(page.locator(".results-grid article")).toHaveCount(4);
      await page.getByRole("heading", { name: "Dashboard Premium" }).click();
      await page.locator(".buy-row .button").click();
      await page.getByRole("dialog").getByText("Passer la commande").click();
      await page.locator(".customer").waitFor();
      await page.waitForLoadState("networkidle");
      await page.goto("about:blank");
      await context.close();
      samples.push(sample);
    }
    log("METRICS", width, JSON.stringify(samples));
    for (const s of samples)
      for (const name of ["CLS", "INP", "LCP"])
        expect(Number.isFinite(s[name])).toBeTruthy();
  });
