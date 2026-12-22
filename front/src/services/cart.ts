import { catalog } from "./index";
import { useShipping } from "../store/shipping";
import { shapes } from "../utils/freshener";
import { percentage } from "./coupons";
import { discountMillimes, normalizeCode } from "../config/coupons";
import { minimumUnits, shippingFee } from "../config/commerce";
import type { CartItem, Customization, Delivery, Totals } from "../types";
const round = (amount: number) => Math.round(amount * 1000) / 1000;
export function itemFor(
  variantId: string,
  quantity: number,
  customization?: Customization,
): CartItem | undefined {
  const product = catalog.owner(variantId),
    variant = catalog.variant(variantId);
  if (
    !product ||
    !!product.customizable !== !!customization ||
    !variant?.available ||
    !Number.isInteger(quantity) ||
    quantity < minimumUnits(product.customizable) ||
    (customization && !shapes.some((s) => s === customization.shape)) ||
    quantity > variant.stock
  )
    return;
  return {
    productId: product.id,
    variantId,
    quantity,
    ...(customization ? { customization } : {}),
  };
}
export function lineKey(item: CartItem) {
  return item.customization?.id ?? item.variantId;
}
export function held(items: CartItem[], variantId: string) {
  return items.reduce(
    (total, i) => total + (i.variantId === variantId ? i.quantity : 0),
    0,
  );
}
export function restoreItems(items: CartItem[] = []) {
  const result: CartItem[] = [];
  for (const item of items) {
    const v = catalog.variant(item.variantId);
    if (!v || result.some((i) => lineKey(i) === lineKey(item))) continue;
    const line = itemFor(
      v.id,
      Math.min(item.quantity, v.stock - held(result, v.id)),
      item.customization,
    );
    if (line && (!item.productId || line.productId === item.productId))
      result.push(line);
  }
  return result;
}
export function changeQuantity(
  items: CartItem[],
  key: string,
  delta: number,
  customization?: Customization,
) {
  if (!Number.isInteger(delta) || !delta) return items;
  const current = items.find((i) => lineKey(i) === (customization?.id ?? key));
  const variantId = current?.variantId ?? key;
  const quantity = (current?.quantity ?? 0) + delta;
  if (current && quantity <= 0) return items.filter((i) => i !== current);
  const next = itemFor(
    variantId,
    quantity,
    current?.customization ?? customization,
  );
  if (
    !next ||
    held(items, variantId) + delta > catalog.variant(variantId)!.stock
  )
    return items;
  return current
    ? items.map((i) => (i === current ? next : i))
    : [...items, next];
}
export function promo(value: string) {
  const code = normalizeCode(value);
  return percentage(code) > 0 ? code : "";
}
export function pricing(
  items: CartItem[],
  coupon = "",
  delivery: Delivery = "standard",
  rates = useShipping.getState().rates,
  percent = percentage(normalizeCode(coupon)),
): Totals {
  const subtotal = round(
    items.reduce((sum, item) => sum + catalog.line(item).subtotal, 0),
  );
  const code = promo(coupon);
  const discount =
    discountMillimes(Math.round(subtotal * 1000), percent) / 1000;
  const net = round(subtotal - discount);
  const shipping = items.length
    ? shippingFee(rates, delivery, Math.round(net * 1000))
    : 0;
  return { subtotal, code, discount, shipping, total: round(net + shipping) };
}
export function receipt(items: CartItem[]) {
  return items.map((item) => {
    const { product, variant, quantity } = catalog.line(item);
    return {
      name: product.name,
      sku: variant.sku,
      image: variant.image,
      price: variant.price,
      quantity,
      variant: variant.name,
      ...(item.customization ? { customization: item.customization } : {}),
    };
  });
}
export function checkoutItems(params: URLSearchParams, basket: CartItem[]) {
  const id = params.get("achat");
  if (id === null) return basket;
  const line = itemFor(id, Number(params.get("quantite")));
  return line ? [line] : [];
}
