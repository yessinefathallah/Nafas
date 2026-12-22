import { useInventory } from "../store/inventory";
import { Metadata } from "../routes/Metadata";
import {
  Outlet,
  Link,
  ScrollRestoration,
  useLocation,
  useNavigation,
} from "react-router-dom";
import { useLayoutEffect, useEffect, useRef, useState } from "react";
import { Header, Footer, Overlays, Brand } from "../components/layout/Chrome";
import { Container, Skeleton } from "../components/ui";
import { useStore } from "../store";
import { prefetch } from "../routes/modules";
export function Loading({
  path = window.location.pathname,
}: {
  path?: string;
}) {
  const product = path.startsWith("/product/");
  return (
    <Container className="page">
      <div className="h-10 w-48 bg-border mb-8" />
      {product ? (
        <div className="detail-layout">
          <Skeleton />
          <div className="h-64 bg-border" />
        </div>
      ) : /^\/(shop|collections|search|wishlist)/.test(path) ? (
        <div className="catalog-layout mt-20">
          <aside className="bg-border" />
          <div className="results-grid">
            {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
              <div key={i} className="pb-28">
                <Skeleton />
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div role="status" aria-label="Chargement" className="h-80 bg-border" />
      )}
    </Container>
  );
}
export function Root() {
  const { key, pathname } = useLocation();
  const previousPath = useRef(pathname);
  useLayoutEffect(() => {
    if (previousPath.current !== pathname) {
      document.getElementById("contenu")?.focus({ preventScroll: true });
      previousPath.current = pathname;
    }
  }, [pathname]);
  useLayoutEffect(() => {
    useStore.getState().open(null);
  }, [key]);
  return (
    <div
      onFocus={(e) => prefetch(e.target)}
      onPointerOver={(e) => {
        if (e.pointerType === "mouse") prefetch(e.target);
      }}
    >
      <Metadata />
      <a className="skip" href="#contenu">
        Aller au contenu
      </a>
      <Outlet />
      <ScrollRestoration />
    </div>
  );
}
function Content() {
  const navigation = useNavigation();
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!navigation.location) return;
    const timer = setTimeout(() => setSlow(true), 140);
    return () => {
      clearTimeout(timer);
      setSlow(false);
    };
  }, [navigation.location]);
  return (
    <main id="contenu" tabIndex={-1} aria-busy={slow}>
      {slow && (
        <div className="route-status" role="status">
          Chargement…
        </div>
      )}
      <Outlet />
    </main>
  );
}
export function StoreLayout() {
  const revision = useInventory((s) => s.revision);
  const { pathname } = useLocation();
  const listing =
    /^\/(shop|collections|search|wishlist|about|contact)(\/|$)/.test(
      pathname,
    ) || pathname === "/";
  return (
    <>
      <Header />
      <Content key={listing ? revision : "page"} />
      <Footer />
      <Overlays />
    </>
  );
}
export function CheckoutLayout() {
  const confirmation = useLocation().pathname.startsWith(
    "/order-confirmation/",
  );
  return (
    <>
      <header>
        <Container className="flex items-center justify-between">
          <Brand />
          {confirmation ? (
            <Link to="/shop">Boutique</Link>
          ) : (
            <Link to="/cart">Retour au panier</Link>
          )}
        </Container>
      </header>
      <Content />
    </>
  );
}

export function RouteFailure() {
  return (
    <>
      <title>Page indisponible | NAFAS</title>
      <header>
        <Container className="flex justify-center">
          <Brand />
        </Container>
      </header>
      <main className="wrap py-20 text-center">
        <h1>Page indisponible</h1>
        <p className="mx-auto my-8 max-w-md" role="alert">
          Cette page n’a pas pu se charger. Vérifiez votre connexion puis
          réessayez.
        </p>
        <div className="guest-links justify-center">
          <button className="button" onClick={() => window.location.reload()}>
            Recharger la page
          </button>
          <Link className="text-link" to="/">
            Retour à l’accueil
          </Link>
        </div>
      </main>
    </>
  );
}
