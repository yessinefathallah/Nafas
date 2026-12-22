import { create } from "zustand";
import { rangeProducts } from "../data/launches";
import type { Product } from "../types";
export const useInventory = create<{ products: Product[]; revision: number }>(
  () => ({ products: rangeProducts, revision: 0 }),
);
export function setInventory(products: Product[]) {
  useInventory.setState((s) => ({ products, revision: s.revision + 1 }));
}
