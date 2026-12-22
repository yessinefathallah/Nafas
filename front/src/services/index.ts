import { categories } from "../data/catalog";
import { useInventory } from "../store/inventory";
import type { ApiResponse, Product, CartItem } from "../types";
export const normalize = (s: string) =>
  s.replaceAll("’", "'").toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
const active = () =>
  useInventory.getState().products.filter((p) => !p.archived);
const owner = (id: string) =>
  active().find((p) => p.variants.some((v) => v.id === id));
export const productUrl = (p: Product) =>
  (p.range ? "/nafas/" : "/product/") + p.slug;
export const catalog = {
  categories,
  category: (slug: string) => categories.find((c) => c.slug === slug),
  owner,
  variant: (id: string) => owner(id)?.variants.find((v) => v.id === id),
  related: (product: Product) =>
    active().filter(
      (p) => p.category === product.category && p.id !== product.id,
    ),
  product: (slug?: string) => active().find((p) => p.slug === slug),
  list: (category?: string, q = ""): ApiResponse<Product[]> => {
    const words = normalize(q.trim()).split(/\s+/);
    return {
      data: active().filter((p) => {
        if (category && category !== p.category) return false;
        const text = normalize(
          [
            p.name,
            p.description,
            p.details,
            p.sku,
            ...p.variants.map((v) => v.name),
            p.category,
            categories.find((c) => c.slug === p.category)?.name,
          ].join(" "),
        );
        return words.every((w) => text.includes(w));
      }),
    };
  },
  line: ({ variantId, quantity, customization }: CartItem) => {
    const product = owner(variantId)!;
    const variant = product.variants.find((v) => v.id === variantId)!;
    return {
      product,
      variant,
      quantity,
      customization,
      subtotal: quantity * variant.price,
    };
  },
};
