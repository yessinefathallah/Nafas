import { createBrowserRouter, RouterProvider } from "react-router-dom";
import {
  CheckoutLayout,
  StoreLayout,
  Root,
  Loading,
  RouteFailure,
} from "../layouts";
import { Home } from "../pages/Home";
import { loadCatalog, loadOther } from "./modules";
import { Cart } from "../components/cart/Cart";
const listing = (mode: "shop" | "search" | "wishlist") => async () => {
  const { Catalog } = await loadCatalog();
  return { element: <Catalog mode={mode} /> };
};
const account = () => import("../pages/Account");
const form = (mode: "login" | "register" | "forgot") => async () => {
  const { Auth } = await account();
  return { element: <Auth key={mode} mode={mode} /> };
};
const section =
  (section: "overview" | "profile" | "addresses" | "orders") => async () => {
    const { Account } = await account();
    return { element: <Account section={section} /> };
  };
const missing = async () => ({ Component: (await loadCatalog()).Missing });
const router = createBrowserRouter([
  {
    Component: Root,
    ErrorBoundary: RouteFailure,
    HydrateFallback: Loading,
    children: [
      {
        path: "admin/*",
        lazy: async () => ({
          Component: (await import("../pages/admin/Admin")).Admin,
        }),
      },
      {
        Component: StoreLayout,
        children: [
          { index: true, Component: Home },
          {
            path: "nafas/:slug",
            lazy: async () => ({
              Component: (await import("../pages/Range")).Range,
            }),
          },
          { path: "shop", lazy: listing("shop") },
          { path: "collections/:slug", lazy: listing("shop") },
          {
            path: "product/:slug",
            lazy: async () => ({
              Component: (await import("../pages/Product")).ProductPage,
            }),
          },
          { path: "search", lazy: listing("search") },
          { path: "wishlist", lazy: listing("wishlist") },
          {
            path: "cart",
            lazy: async () => {
              const { Page } = await loadCatalog();
              return {
                element: (
                  <Page title="Panier">
                    <Cart />
                  </Page>
                ),
              };
            },
          },
          { path: "login", lazy: form("login") },
          { path: "register", lazy: form("register") },
          { path: "forgot-password", lazy: form("forgot") },
          {
            path: "contact",
            lazy: async () => ({ Component: (await loadOther()).Contact }),
          },
          {
            path: "about",
            lazy: async () => ({ Component: (await loadOther()).About }),
          },
          {
            path: "account",
            lazy: section("overview"),
          },
          {
            path: "account/orders",
            lazy: section("orders"),
          },
          { path: "account/profile", lazy: section("profile") },
          { path: "account/addresses", lazy: section("addresses") },
          {
            path: "account/orders/:id",
            lazy: async () => ({ Component: (await account()).OrderDetails }),
          },
          {
            path: "infos/:slug",
            lazy: async () => ({ Component: (await loadOther()).Information }),
          },
          { path: "404", lazy: missing },
          { path: "*", lazy: missing },
        ],
      },
      {
        Component: CheckoutLayout,
        children: [
          {
            path: "checkout",
            lazy: async () => ({
              Component: (await import("../pages/Checkout")).Checkout,
            }),
          },
          {
            path: "order-confirmation/:id",
            lazy: async () => {
              const { OrderDetails } = await account();
              return { element: <OrderDetails confirmation /> };
            },
          },
        ],
      },
    ],
  },
]);
export function App() {
  return <RouterProvider router={router} />;
}
