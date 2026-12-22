import { catalog } from "./index";
import type { Product, ProductVariant } from "../types";
export const pageSize = 12;
export type Result = { product: Product; variant: ProductVariant };
export function discover(
  params: URLSearchParams,
  slug?: string,
  favorites?: string[],
) {
  const scope = catalog
    .list(slug, params.get("q") ?? "")
    .data.filter((p) => !favorites || favorites.includes(p.slug));
  const categories = params.getAll("categorie");
  const stock = params.get("stock") === "1";
  const min = Number(params.get("min") || 0),
    max = Number(params.get("max") || Infinity);
  const sort = params.get("tri");
  const facets = new Map<string, Set<string>>();
  const results: Result[] = [];
  for (const p of scope) {
    if (!slug && categories.length && !categories.includes(p.category))
      continue;
    if (p.variants.length > 1) {
      const options = facets.get(p.option) ?? new Set<string>();
      p.variants.forEach((v) => options.add(v.name));
      facets.set(p.option, options);
    }
    const choices = params.getAll("option");
    const matching = p.variants.filter(
      (v) =>
        (!stock || v.available) &&
        v.price >= min &&
        v.price <= max &&
        (!choices.length || choices.includes(p.option + ":" + v.name)),
    );
    if (!matching.length) continue;
    const variant = matching.find((v) => v.available) ?? matching[0];
    results.push({ product: p, variant });
  }
  results.sort((a, b) => {
    if (sort === "recent")
      return b.product.createdAt.localeCompare(a.product.createdAt);
    if (sort === "1" || sort === "-1")
      return (a.variant.price - b.variant.price) * Number(sort);
    return Number(b.product.featured) - Number(a.product.featured);
  });
  const pages = Math.max(1, Math.ceil(results.length / pageSize));
  const page = Math.min(
    pages,
    Math.max(1, Math.floor(Number(params.get("page")) || 1)),
  );
  return {
    facets,
    total: results.length,
    pages,
    page,
    items: results.slice((page - 1) * pageSize, page * pageSize),
  };
}
