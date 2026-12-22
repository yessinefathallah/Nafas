export interface ProductVariant {
  id: string;
  sku: string;
  name: string;
  price: number;
  originalPrice?: number;
  stock: number;
  available: boolean;
  image: string;
}
export interface Product {
  version?: number;
  archived?: boolean;
  range?: boolean;
  customizable?: boolean;
  id: string;
  slug: string;
  sku: string;
  name: string;
  description: string;
  details: string;
  category: string;
  price: number;
  originalPrice?: number;
  image: string;
  images: string[];
  stock: number;
  available: boolean;
  variants: ProductVariant[];
  option: string;
  specifications: Record<string, string>;
  usage: string;
  featured: boolean;
  bestseller: boolean;
  createdAt: string;
}
export interface Category {
  description: string;
  slug: string;
  name: string;
  image: string;
  short: string;
}
export interface Customization {
  id: string;
  shape: string;
  sides: string[];
}
export interface CartItem {
  customization?: Customization;
  productId: string;
  variantId: string;
  quantity: number;
}
export interface Address {
  street: string;
  city: string;
  postalCode: string;
  governorate: string;
}
export interface Profile {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
}
export interface User extends Profile {
  role?: "admin" | "customer";
  id: string;
  addresses: Address[];
}
export type Delivery = "standard" | "express";
export type Payment = "cash" | "online";
export interface CheckoutValues extends Address, Profile {
  instructions: string;
  delivery: Delivery;
  payment: Payment;
}
export interface Totals {
  couponPercent?: number;
  subtotal: number;
  discount: number;
  shipping: number;
  total: number;
  code: string;
}
export const stages = [
  "Nouvelle",
  "Confirmée",
  "En préparation",
  "Expédiée",
  "Livrée",
  "Annulée",
] as const;
export type Stage = (typeof stages)[number];
export interface Order extends Totals {
  confirmation?: {
    state: "pending" | "sending" | "accepted" | "failed" | "cancelled";
    error?: string;
  };
  stage?: Stage;
  id: string;
  items: CartItem[];
  createdAt: string;
  status: "simulation" | "received";
  customer?: CheckoutValues;
  delivery: Delivery;
  payment: Payment;
  owner?: string;
  lines: ReceiptLine[];
}
export interface ReceiptLine {
  sku?: string;
  customization?: Customization;
  name: string;
  image: string;
  variant: string;
  quantity: number;
  price: number;
}
export interface ApiResponse<T> {
  data: T;
  error?: string;
}
