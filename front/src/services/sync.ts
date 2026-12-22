import { rememberCoupon } from "./coupons";
import { loadShipping } from "./shipping";
import { request, rest, useMockApi } from "./api";
import { useStore } from "../store";
import { useSession } from "../store/session";
import { loadInventory } from "./inventory";
import { restoreItems } from "./cart";
import type { CartItem } from "../types";
type Shopping = {
  items: CartItem[];
  favorites: string[];
  coupon: string;
  couponPercent: number;
};
let applying = false;
let queue = Promise.resolve();
let started = false;
export async function flushShopping() {
  await queue;
}
export async function refreshShopping() {
  if (useMockApi) return;
  const data = await request<Shopping>("GET", "/shopping");
  const { couponPercent, ...shopping } = data;
  rememberCoupon(shopping.coupon, couponPercent);
  applying = true;
  try {
    useStore.setState({
      ...shopping,
      items: restoreItems(data.items),
      orders: [],
    });
  } finally {
    applying = false;
  }
}
export async function initialize() {
  await loadShipping();
  if (useMockApi) return loadInventory();
  const user = await rest.auth.me();
  if (user) useSession.getState().identify(user);
  await loadInventory();
  await refreshShopping();
  if (started) return;
  started = true;
  useStore.subscribe((s, prev) => {
    if (
      applying ||
      (s.items === prev.items &&
        s.favorites === prev.favorites &&
        s.coupon === prev.coupon)
    )
      return;
    const snapshot = {
      items: s.items,
      favorites: s.favorites,
      coupon: s.coupon,
    };
    queue = queue
      .catch(() => {})
      .then(async () => {
        const result = await request<Shopping>("PATCH", "/shopping", snapshot);
        if (snapshot.coupon && useStore.getState().coupon === snapshot.coupon) {
          rememberCoupon(snapshot.coupon, result.couponPercent);
          if (!result.coupon) useStore.getState().apply("");
        }
        useStore.setState({ syncError: "" });
      });
    void queue.catch(() =>
      useStore.setState({
        syncError:
          "Panier non synchronisé. Vérifiez le stock ou votre connexion.",
      }),
    );
  });
}
