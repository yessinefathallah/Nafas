import { useMockApi } from "../services/api";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { removeDesign } from "../services/artwork";
import { catalog } from "../services";
import {
  changeQuantity,
  pricing,
  promo,
  receipt,
  restoreItems,
} from "../services/cart";
import type { CartItem, Customization, Order, Stage } from "../types";
type Overlay = "menu" | "cart" | "search" | null;
interface CartState {
  items: CartItem[];
  coupon: string;
  change: (variantId: string, delta: number) => boolean;
  add: (
    variantId: string,
    quantity: number,
    fromWishlist?: boolean,
    customization?: Customization,
  ) => boolean;
  clear: () => void;
  apply: (value: string) => boolean;
}
interface WishlistState {
  favorites: string[];
  toggle: (slug: string) => void;
}
interface State extends CartState, WishlistState {
  syncError?: string;
  orders: Order[];
  updateStage: (id: string, stage: Stage) => void;
  overlay: Overlay;
  open: (overlay: Overlay) => void;
  complete: (order: Order, direct?: boolean) => void;
}
function restoreOrder(order: Order): Order {
  if (order.lines) return order;
  const items = restoreItems(order.items);
  return {
    ...order,
    items,
    ...pricing(items),
    total: order.total,
    shipping: 0,
    lines: receipt(items),
  };
}
export const useStore = create<State>()(
  persist(
    (set, get) => ({
      items: [],
      favorites: [],
      orders: [],
      updateStage: (id, stage) =>
        set((s) => ({
          orders: s.orders.map((o) => (o.id === id ? { ...o, stage } : o)),
        })),
      coupon: "",
      overlay: null,
      open: (overlay) => {
        if (get().overlay !== overlay) set({ overlay });
      },
      toggle: (slug) =>
        set(({ favorites }) => ({
          favorites: favorites.includes(slug)
            ? favorites.filter((s) => s !== slug)
            : [...favorites, slug],
        })),
      change: (id, delta) => {
        const state = get(),
          items = changeQuantity(state.items, id, delta);
        if (items === state.items) return false;
        set({ items, coupon: items.length ? state.coupon : "" });
        return true;
      },
      add: (id, quantity, fromWishlist = false, customization) => {
        if (quantity < 1) return false;
        const state = get(),
          items = changeQuantity(state.items, id, quantity, customization);
        if (items === state.items) return false;
        const slug = catalog.owner(id)?.slug;
        set({
          items,
          overlay: "cart",
          favorites: fromWishlist
            ? state.favorites.filter((s) => s !== slug)
            : state.favorites,
        });
        return true;
      },
      clear: () => set({ items: [], coupon: "" }),
      apply: (value) => {
        const code = promo(value);
        if (value && !code) return false;
        set({ coupon: code });
        return true;
      },
      complete: (order, direct = false) =>
        set((state) => {
          if (state.orders.some((o) => o.id === order.id)) return state;
          return {
            orders: [order, ...state.orders],
            items: direct ? state.items : [],
            coupon: direct ? state.coupon : "",
            overlay: null,
          };
        }),
    }),
    {
      name: useMockApi ? "nafas-v1" : "nafas-connected",
      skipHydration: !useMockApi,
      merge: (saved, current) => {
        const data = saved as Partial<State> | undefined;
        return {
          ...current,
          items: restoreItems(data?.items),
          coupon: promo(data?.coupon ?? ""),
          favorites: (data?.favorites ?? []).filter((slug) =>
            catalog.product(slug),
          ),
          orders: (data?.orders ?? []).map(restoreOrder),
        };
      },
      partialize: ({ items, favorites, orders, coupon }) =>
        useMockApi
          ? {
              items,
              favorites,
              orders,
              coupon,
            }
          : {},
    },
  ),
);

// Removing an unsubmitted line releases its files. Completed orders keep their own references.
useStore.subscribe((state, previous) => {
  if (!useMockApi || previous.items === state.items) return;
  for (const { customization } of previous.items) {
    if (!customization) continue;
    const kept = (item: CartItem) =>
      item.customization?.id === customization.id;
    if (
      !state.items.some(kept) &&
      !state.orders.some((order) => order.items.some(kept))
    )
      void removeDesign(customization.id).catch(() => {});
  }
});
