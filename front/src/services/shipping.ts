import { useEffect } from "react";
import { request, useMockApi } from "./api";
import { defaultShipping, type ShippingSettings } from "../config/commerce";
import { useShipping } from "../store/shipping";
const key = "nafas-shipping";
let revision = 0;
export async function loadShipping() {
  const current = ++revision;
  const rates: ShippingSettings = useMockApi
    ? (JSON.parse(localStorage.getItem(key) ?? "null") ?? defaultShipping)
    : await request("GET", "/shipping");
  if (current === revision) useShipping.setState({ rates });
}
export async function saveShipping(input: ShippingSettings) {
  const rates = useMockApi
    ? input
    : await request<ShippingSettings>("PATCH", "/admin/shipping", input);
  revision++;
  useShipping.setState({ rates });
  localStorage.setItem(key, JSON.stringify(rates));
}
export function useRates() {
  const rates = useShipping((s) => s.rates);
  useEffect(() => {
    const refresh = () => void loadShipping().catch(() => {});
    const storage = (e: StorageEvent) => {
      if (e.key === key) refresh();
    };
    refresh();
    window.addEventListener("focus", refresh);
    window.addEventListener("storage", storage);
    return () => {
      window.removeEventListener("focus", refresh);
      window.removeEventListener("storage", storage);
    };
  }, []);
  return rates;
}
