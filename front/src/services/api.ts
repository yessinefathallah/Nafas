import type {
  Address,
  ApiResponse,
  CartItem,
  Category,
  CheckoutValues,
  Order,
  Product,
  Profile,
  User,
  Totals,
} from "../types";
import type { Credentials } from "./auth";

export const useMockApi =
  import.meta.env.VITE_USE_MOCK_API === "true" ||
  import.meta.env.SSR ||
  import.meta.env.MODE === "test";
type Method = "GET" | "POST" | "PATCH" | "DELETE";
export class ApiError extends Error {
  constructor(message: string, status = 0) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
  readonly status: number;
}
export function createClient(base: string) {
  const root = base.replace(/\/+$/, "");
  return async function request<T>(
    method: Method,
    path: string,
    body?: unknown,
    signal?: AbortSignal,
  ): Promise<T> {
    try {
      const response = await fetch(root + path, {
        method,
        signal,
        credentials: "include",
        headers: {
          Accept: "application/json",
          "X-NAFAS": "store",
          ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      if (!response.ok) {
        const failure = await response.json().catch(() => null);
        if (typeof failure?.error === "string")
          throw new ApiError(failure.error, response.status);
        throw new ApiError(
          response.status === 401
            ? "Reconnectez-vous pour continuer."
            : response.status === 409
              ? "La sélection a changé. Vérifiez votre panier."
              : "La demande a échoué. Réessayez.",
          response.status,
        );
      }
      if (response.status === 204) return undefined as T;
      const payload: ApiResponse<T> = await response.json();
      if (
        !payload ||
        typeof payload !== "object" ||
        !("data" in payload) ||
        payload.error
      )
        throw new ApiError("Réponse du serveur invalide.", response.status);
      return payload.data;
    } catch (error) {
      if (signal?.aborted || error instanceof ApiError) throw error;
      throw new ApiError(
        "Service indisponible. Vérifiez votre connexion et réessayez.",
      );
    }
  };
}
export type ContactMessage = {
  name: string;
  email: string;
  subject: string;
  message: string;
};
type SavedAddress = Address & { id: string };
type ServerCart = Totals & { items: (CartItem & { id: string })[] };
type Wishlist = { id: string; productId: string }[];
type OrderInput = {
  direct?: boolean;
  expectedTotal: number;
  items: CartItem[];
  checkout: CheckoutValues;
  code: string;
  requestId: string;
};
const id = encodeURIComponent;
export function endpoints(request: ReturnType<typeof createClient>) {
  return {
    products: (params: URLSearchParams, signal?: AbortSignal) =>
      request<{ items: Product[]; total: number }>(
        "GET",
        "/products" + (params.size ? "?" + params : ""),
        undefined,
        signal,
      ),
    product: (slug: string, signal?: AbortSignal) =>
      request<Product>("GET", "/products/" + id(slug), undefined, signal),
    categories: (signal?: AbortSignal) =>
      request<Category[]>("GET", "/categories", undefined, signal),
    auth: {
      register: (input: Profile & Credentials) =>
        request<User>("POST", "/auth/register", input),
      login: (input: Credentials) =>
        request<User | { changeToken: string }>("POST", "/auth/login", input),
      logout: () => request<void>("POST", "/auth/logout"),
      me: (signal?: AbortSignal) =>
        request<User | null>("GET", "/auth/me", undefined, signal),
      forgot: (email: string) =>
        request<void>("POST", "/auth/forgot-password", { email }),
    },
    cart: {
      get: (signal?: AbortSignal) =>
        request<ServerCart>("GET", "/cart", undefined, signal),
      add: (item: CartItem) => request<ServerCart>("POST", "/cart/items", item),
      update: (key: string, quantity: number) =>
        request<ServerCart>("PATCH", "/cart/items/" + id(key), { quantity }),
      remove: (key: string) =>
        request<ServerCart>("DELETE", "/cart/items/" + id(key)),
    },
    wishlist: {
      get: (signal?: AbortSignal) =>
        request<Wishlist>("GET", "/wishlist", undefined, signal),
      add: (productId: string) =>
        request<Wishlist>("POST", "/wishlist/items", { productId }),
      remove: (key: string) =>
        request<Wishlist>("DELETE", "/wishlist/items/" + id(key)),
    },
    orders: {
      create: (data: OrderInput) =>
        request<Order>("POST", "/orders", {
          items: data.items,
          direct: data.direct,
          expectedTotal: data.expectedTotal,
          code: data.code,
          checkout: data.checkout,
          requestId: data.requestId,
        }),
      list: (signal?: AbortSignal) =>
        request<Order[]>("GET", "/orders/me", undefined, signal),
      get: (key: string, signal?: AbortSignal) =>
        request<Order>("GET", "/orders/" + id(key), undefined, signal),
    },
    customer: {
      update: (data: Partial<Profile>) =>
        request<User>("PATCH", "/users/me", data),
      addresses: (signal?: AbortSignal) =>
        request<SavedAddress[]>("GET", "/addresses", undefined, signal),
      add: (data: Address) => request<SavedAddress>("POST", "/addresses", data),
      edit: (key: string, data: Partial<Address>) =>
        request<SavedAddress>("PATCH", "/addresses/" + id(key), data),
      remove: (key: string) => request<void>("DELETE", "/addresses/" + id(key)),
    },
    contact: (input: ContactMessage, signal?: AbortSignal) =>
      request<void>("POST", "/contact", input, signal),
    newsletter: (email: string, signal?: AbortSignal) =>
      request<void>("POST", "/newsletter", { email }, signal),
  };
}
export const baseUrl = import.meta.env.VITE_API_URL || "/api";
export const request = createClient(baseUrl);
export const rest = endpoints(request);
export const enquiries: Pick<typeof rest, "contact" | "newsletter"> = useMockApi
  ? { contact: async () => {}, newsletter: async () => {} }
  : rest;
