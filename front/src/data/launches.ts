import { launches } from "../config/brand";
import type { Product } from "../types";

// Temporary storefront data until prices and stock come from the API.
const options = {
  personnalisation: {
    price: 8,
    stock: 500,
    names: ["Musc", "Vanille", "Océan"],
  },
  "dashboard-premium": {
    price: 24,
    stock: 30,
    names: ["Citron", "Océan", "Vanille"],
  },
  "interieur-magic": { price: 27, stock: 25, names: ["Spray intérieur"] },
  "renovateur-premium": { price: 29, stock: 20, names: ["Spray pneus"] },
};
export const rangeProducts: Product[] = launches.map((item, index) => {
  const { price, stock, names } = options[item.slug];
  const sku = "NAF-SIG-0" + (index + 1);
  const custom = item.slug === "personnalisation";
  const variants = names.map((name, i) => ({
    id: item.slug + "-" + i,
    name,
    sku: sku + "-" + (i + 1),
    price,
    stock,
    image: item.image,
    available: true,
  }));
  return {
    ...item,
    id: "nafas-" + item.slug,
    sku,
    price,
    stock: stock * variants.length,
    available: true,
    variants,
    images: custom ? [item.image, "/nafas/rond.jpg"] : [item.image],
    details:
      item.short +
      (custom ? " · Désodorisant personnalisable, air freshener" : ""),
    usage: custom
      ? "Suspendez le support sans gêner la visibilité."
      : "Respectez les instructions du flacon.",
    option: names.length > 1 ? "Parfum" : "Format",
    specifications: { Usage: item.short },
    featured: true,
    bestseller: false,
    createdAt: custom ? "2026-12-14" : "2026-11-30",
    customizable: custom,
    range: true,
  };
});
