import { catalog } from "../../services";
import { Link } from "react-router-dom";
import { Heart, Search, ShoppingBag, UserRound, Menu } from "lucide-react";
import { Container, Drawer } from "../ui";
import { Nav, MobileNav } from "../navigation/Nav";
import { Cart } from "../cart/Cart";
import { useStore } from "../../store";
import { SearchPanel } from "../navigation/Search";
import { brand } from "../../config/brand";
import { settings } from "../../config/store";
export function Brand() {
  return (
    <Link to="/" className="brand">
      <img src={settings.logo} width="328" height="142" alt="NAFAS — نفس" />
    </Link>
  );
}
export function Header() {
  const open = useStore((s) => s.open);
  const saved = useStore((s) => s.favorites.length);
  const count = useStore((s) =>
    s.items.reduce((sum, i) => sum + i.quantity, 0),
  );
  return (
    <>
      {catalog.product("personnalisation") && (
        <Link className="announcement" to="/nafas/personnalisation">
          Personnalisez votre arbre parfumé <span aria-hidden="true">→</span>
        </Link>
      )}
      <header className="sticky top-0">
        <Container className="flex justify-between items-center">
          <button
            className="lg:hidden"
            onClick={() => open("menu")}
            aria-label="Menu"
          >
            <Menu />
          </button>
          <Brand />
          <Nav />
          <div className="icons">
            <button aria-label="Rechercher" onClick={() => open("search")}>
              <Search />
            </button>
            <Link
              aria-label="Mon compte"
              className="hidden sm:block"
              to="/account"
            >
              <UserRound />
            </Link>
            <Link
              className="hidden sm:block"
              aria-label="Favoris"
              to="/wishlist"
            >
              <Heart fill={saved ? "currentColor" : "none"} />
            </Link>
            <button
              className="relative"
              data-bag
              aria-label={"Panier, " + count}
              onClick={() => open("cart")}
            >
              <ShoppingBag />
              <small aria-live="polite">{count}</small>
            </button>
          </div>
        </Container>
      </header>
    </>
  );
}
export function Overlays() {
  const overlay = useStore((s) => s.overlay);
  if (!overlay) return null;
  const close = () => useStore.getState().open(null);
  return (
    <Drawer
      kind={overlay}
      key={overlay}
      title={{ menu: "Menu", cart: "Panier", search: "Recherche" }[overlay]}
      close={close}
    >
      <div
        onClick={(e) => {
          if ((e.target as Element).closest("a") && !e.ctrlKey && !e.metaKey)
            close();
        }}
      >
        {overlay === "cart" ? (
          <Cart drawer />
        ) : overlay === "menu" ? (
          <MobileNav />
        ) : (
          <SearchPanel />
        )}
      </div>
    </Drawer>
  );
}
export function Footer() {
  return (
    <footer>
      <Container>
        <div className="footer-grid">
          <div>
            <Brand />
            <p className="mt-4 text-sm">Tunisie · TND</p>
            <a
              className="text-sm"
              href={brand.instagram}
              target="_blank"
              rel="noreferrer"
            >
              Instagram ↗
            </a>
          </div>
          <div>
            <h2>NAFAS</h2>
            <Link to="/shop">Boutique</Link>
            <Link to="/#collections">Collections</Link>
            <Link to="/about">À propos</Link>
            {catalog.product("personnalisation") && (
              <Link to="/nafas/personnalisation">Sur mesure</Link>
            )}
          </div>
          <div>
            <h2>Service client</h2>
            <Link to="/account/orders">Mes commandes</Link>
            <Link to="/infos/livraison">Livraison et retours</Link>
            <Link to="/cart">Mon panier</Link>
          </div>
          <div>
            <h2>Informations</h2>
            <Link to="/contact">Contact</Link>
            <Link to="/wishlist">Mes favoris</Link>
          </div>
        </div>
        <div className="flex flex-wrap gap-x-6 border-t border-white/20 pt-5 mt-8 text-xs">
          <div className="me-auto flex flex-col gap-2 self-center max-md:basis-full max-md:mb-2 md:flex-row md:items-center md:gap-4">
            <span>© NAFAS</span>
            <span className="text-ivory/80 md:border-s md:border-white/25 md:ps-4">
              Site réalisé par{" "}
              <strong className="font-semibold text-gold">Yessine Fathallah</strong>
            </span>
          </div>
          <Link to="/admin">Administration</Link>
          <Link to="/infos/mentions">Mentions légales</Link>
          <Link to="/infos/confidentialite">Confidentialité</Link>
        </div>
      </Container>
    </footer>
  );
}
