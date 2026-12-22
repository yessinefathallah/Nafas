import { create } from "zustand";
import { defaultShipping, type ShippingSettings } from "../config/commerce";
export const useShipping = create<{ rates: ShippingSettings }>(() => ({
  rates: defaultShipping,
}));
