const prefetched = new Set<string>();
export const loadCatalog = () => import("../pages/Catalog");
export const loadOther = () => import("../pages/Other");
export function prefetch(target: EventTarget | null) {
  if (!(target instanceof Element)) return;
  const href = target.closest("a")?.getAttribute("href");
  if (!href?.startsWith("/") || href === "/") return;
  const key = href.split(/[?#]/)[0].split("/")[1];
  if (prefetched.has(key)) return;
  prefetched.add(key);
  const load =
    key === "admin"
      ? () => import("../pages/admin/Admin")
      : key === "nafas"
        ? () => import("../pages/Range")
        : href.startsWith("/checkout")
          ? () => import("../pages/Checkout")
          : /^\/(account|register|login|forgot-password)/.test(href)
            ? () => import("../pages/Account")
            : href.startsWith("/product/")
              ? () => import("../pages/Product")
              : /^\/(shop|collections|product|search|wishlist|cart|404)(\/|\?|$)/.test(
                    href,
                  )
                ? loadCatalog
                : loadOther;
  void load().catch(() => {
    prefetched.delete(key);
  });
}
