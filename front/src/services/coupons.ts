import { create } from "zustand";
import {
  codeFormat,
  couponStatus,
  unlimited,
  type CouponInput,
  normalizeCode,
  seedCoupons,
  type Coupon,
} from "../config/coupons";
import { request, useMockApi } from "./api";

const storageKey = "nafas-demo-coupons";
function demoList(): Coupon[] {
  if (typeof window === "undefined") return seedCoupons;
  const rows: CouponInput[] =
    JSON.parse(window.localStorage.getItem(storageKey) ?? "null") ??
    seedCoupons;
  return rows.map((row) => ({ ...unlimited, ...row }));
}
const cached = create<Map<string, number>>(
  () =>
    new Map(
      useMockApi
        ? demoList()
            .filter((c) => couponStatus(c) === "Actif")
            .map((c) => [c.code, c.percent])
        : [],
    ),
);
export const percentage = (code: string) => cached.getState().get(code) ?? 0;
export const usePercentage = (code: string) =>
  cached((state) => state.get(code) ?? 0);
export function rememberCoupon(code: string, percent: number) {
  if (!code || percentage(code) === percent) return;
  const next = new Map(cached.getState());
  if (percent) next.set(code, percent);
  else next.delete(code);
  cached.setState(next, true);
}
export async function verifyCoupon(value: string) {
  const code = normalizeCode(value);
  if (!codeFormat.test(code)) return null;
  const match = useMockApi
    ? demoList().find((c) => couponStatus(c) === "Actif" && c.code === code)
    : await request<Pick<Coupon, "code" | "percent" | "active"> | null>(
        "POST",
        "/coupons/validate",
        { code },
      );
  rememberCoupon(code, match?.percent ?? 0);
  return match;
}
export async function listCoupons() {
  return useMockApi ? demoList() : request<Coupon[]>("GET", "/admin/coupons");
}
export async function saveCoupon(coupon: CouponInput, isNew: boolean) {
  const { code, percent, active, expiresOn, usageLimit } = coupon;
  const fields = { percent, active, expiresOn, usageLimit };
  let saved: Coupon;
  if (useMockApi) {
    const rows = demoList();
    if (isNew && rows.some((c) => c.code === code))
      throw Error("Ce code existe déjà.");
    saved = {
      code,
      ...fields,
      uses: rows.find((c) => c.code === code)?.uses ?? 0,
    };
    localStorage.setItem(
      storageKey,
      JSON.stringify(
        isNew
          ? [saved, ...rows]
          : rows.map((c) => (c.code === code ? saved : c)),
      ),
    );
  } else {
    saved = isNew
      ? await request<Coupon>("POST", "/admin/coupons", { code, ...fields })
      : await request<Coupon>(
          "PATCH",
          "/admin/coupons/" + encodeURIComponent(code),
          fields,
        );
  }
  rememberCoupon(code, couponStatus(saved) === "Actif" ? saved.percent : 0);
  return saved;
}
