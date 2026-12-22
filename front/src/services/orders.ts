import { rest, useMockApi } from "./api";
import type { CartItem, CheckoutValues, Order } from "../types";
import { verifyDesign } from "./artwork";
import { checkoutSchema } from "./forms";
import { pricing, receipt, restoreItems } from "./cart";
import { useStore } from "../store";
interface OrderRequest {
  items: CartItem[];
  checkout: CheckoutValues;
  code: string;
  owner?: string;
  requestId: string;
  direct?: boolean;
  expectedTotal?: number;
}
export interface OrderService {
  create: (request: OrderRequest) => Promise<Order>;
  list: (owner?: string) => Promise<Order[]>;
  get: (id: string, owner?: string) => Promise<Order | undefined>;
}
// Only the offline demo uses this in-memory contact map.
const contacts = new Map<string, CheckoutValues>();
export const orderContact = (id: string) =>
  useMockApi
    ? contacts.get(id)
    : useStore.getState().orders.find((o) => o.id === id)?.customer;
async function receiptThumbnail(src: string) {
  if (!src.startsWith("data:")) return src;
  const img = new Image();
  img.src = src;
  await img.decode();
  const canvas = document.createElement("canvas");
  const scale = 160 / Math.max(img.naturalWidth, img.naturalHeight);
  canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
  canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/webp", 0.8);
}
const created = new Map<string, Order>();
export const mockOrders: OrderService = {
  async create({ items, checkout, code, owner, requestId }) {
    const existing = created.get(requestId);
    if (existing) return existing;
    const data = checkoutSchema.parse(checkout);
    const valid = restoreItems(items);
    if (
      !items.length ||
      valid.length !== items.length ||
      valid.some(
        (i, n) =>
          i.quantity !== items[n].quantity ||
          i.productId !== items[n].productId,
      )
    )
      throw new Error("Stock insuffisant. Vérifiez votre panier.");
    for (const item of valid)
      if (item.customization) await verifyDesign(item.customization);
    const lines = receipt(valid);
    for (const line of lines) line.image = await receiptThumbnail(line.image);
    const previous = created.get(requestId);
    if (previous) return previous;
    const totals = pricing(valid, code, data.delivery);
    if (totals.code !== code) throw new Error("Vérifiez le code promotionnel.");
    const order: Order = {
      id: "NF-" + crypto.randomUUID().slice(0, 8).toUpperCase(),
      status: "simulation",
      createdAt: new Date().toISOString(),
      owner,
      items: valid,
      lines,
      delivery: data.delivery,
      payment: data.payment,
      ...totals,
    };
    contacts.set(order.id, data);
    created.set(requestId, order);
    return order;
  },
  async list(owner) {
    return useStore.getState().orders.filter((o) => o.owner === owner);
  },
  async get(id, owner) {
    return useStore
      .getState()
      .orders.find((o) => o.id === id && o.owner === owner);
  },
};
export const ordersService: OrderService = useMockApi
  ? mockOrders
  : {
      create: ({ items, checkout, requestId, code, direct, expectedTotal }) =>
        rest.orders.create({
          items,
          checkout,
          requestId,
          code,
          direct,
          expectedTotal:
            expectedTotal ?? pricing(items, code, checkout.delivery).total,
        }),
      list: () => rest.orders.list(),
      get: (id) => rest.orders.get(id),
    };
