import { usePercentage } from "../services/coupons";
import { useRates } from "../services/shipping";
import { useMemo } from "react";
import { useStore } from "../store";
import { catalog } from "../services";
import { pricing } from "../services/cart";
export function useCart() {
  const rates = useRates();
  const items = useStore((s) => s.items);
  const coupon = useStore((s) => s.coupon);
  const percent = usePercentage(coupon);
  return useMemo(
    () => ({
      items,
      lines: items.map(catalog.line),
      rates,
      ...pricing(items, coupon, "standard", rates, percent),
    }),
    [items, coupon, rates, percent],
  );
}
