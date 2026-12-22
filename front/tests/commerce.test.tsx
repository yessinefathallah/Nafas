import "@testing-library/jest-dom/vitest";
import { afterEach, test, expect, vi } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { Cart } from "../src/components/cart/Cart";
import { useStore } from "../src/store";
import { checkoutSchema } from "../src/services/forms";
import { discover } from "../src/services/discovery";
import { pricing, itemFor } from "../src/services/cart";
import { createClient, endpoints } from "../src/services/api";
afterEach(() => {
  cleanup();
  useStore.getState().clear();
  vi.unstubAllGlobals();
});
test("discount precedes shipping, unavailable and excessive quantities fail", () => {
  const items = [
    itemFor("dashboard-premium-0", 4)!,
    itemFor("interieur-magic-0", 1)!,
  ];
  expect(pricing(items).shipping).toBe(0);
  expect(pricing(items, "NAFAS10")).toMatchObject({
    discount: 12.3,
    shipping: 8,
    total: 118.7,
  });
  expect(itemFor("dashboard-premium-0", 31)).toBeUndefined();
  expect(itemFor("net250", 1)).toBeUndefined();
});
test("filters and sorting apply to available variants", () => {
  const result = discover(
    new URLSearchParams("categorie=nettoyage&stock=1&tri=-1"),
  );
  expect(result.items.map((r) => r.variant.price)).toEqual([27, 24]);
  expect(checkoutSchema.safeParse({ email: "invalid" }).success).toBe(false);
});
test("cart updates totals, enforces limits and removes the line", async () => {
  const user = userEvent.setup();
  useStore.getState().change("dashboard-premium-0", 29);
  render(
    <MemoryRouter>
      <Cart />
    </MemoryRouter>,
  );
  const plus = screen.getByRole("button", { name: /Augmenter/ });
  await user.click(plus);
  expect(plus).toBeDisabled();
  expect(screen.getByText("Livraison standard offerte")).toBeVisible();
  await user.click(screen.getByRole("button", { name: /Retirer/ }));
  expect(screen.getByText("Votre panier est vide")).toBeVisible();
});
test("wishlist survives persistence and moves only available choices", async () => {
  const store = useStore.getState();
  store.toggle("interieur-magic");
  await useStore.persist.rehydrate();
  store.add("net250", 1, true);
  expect(useStore.getState().favorites).toContain("interieur-magic");
  store.add("interieur-magic-0", 1, true);
  expect(useStore.getState().favorites).toEqual([]);
});
test("REST transport encodes paths, includes cookies, supports cancellation and reports HTTP errors", async () => {
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ data: { slug: "abc" } }))
    .mockResolvedValueOnce(new Response(null, { status: 409 }));
  vi.stubGlobal("fetch", fetcher);
  const api = endpoints(createClient("/api/"));
  const controller = new AbortController();
  await api.product("a/b", controller.signal);
  expect(fetcher).toHaveBeenCalledWith(
    "/api/products/a%2Fb",
    expect.objectContaining({
      credentials: "include",
      signal: controller.signal,
    }),
  );
  await expect(api.cart.remove("id")).rejects.toMatchObject({ status: 409 });
});
