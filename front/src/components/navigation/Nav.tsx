import { useCallback, useEffect, useRef, useState } from "react";
import { NavLink, Link, useLocation } from "react-router-dom";
import {
  ChevronDown,
  ArrowUpRight,
  Search,
  Heart,
  UserRound,
} from "lucide-react";
import { catalog } from "../../services";
import { useStore } from "../../store";
const groups = [
  { title: "Habitacle", slugs: ["parfums", "nettoyage", "accessoires"] },
  { title: "Soin automobile", slugs: ["exterieur", "detailing", "kits"] },
];
function Categories({ slugs }: { slugs: string[] }) {
  return slugs.map((slug) => (
    <Link key={slug} to={"/collections/" + slug}>
      {catalog.categories.find((c) => c.slug === slug)?.name}
    </Link>
  ));
}
export function MobileNav() {
  return (
    <nav className="mobile-nav" aria-label="Navigation mobile">
      <button onClick={() => useStore.getState().open("search")}>
        <Search /> Rechercher
      </button>
      <NavLink to="/">Accueil</NavLink>
      <Link to="/shop">Toute la boutique</Link>
      {groups.map((g) => (
        <details key={g.title}>
          <summary>
            {g.title}
            <ChevronDown size={18} />
          </summary>
          <Categories slugs={g.slugs} />
        </details>
      ))}
      {catalog.product("personnalisation") && (
        <Link to="/nafas/personnalisation">Sur mesure</Link>
      )}
      <Link to="/about">À propos</Link>
      <Link to="/account">
        <UserRound />
        Mon compte
      </Link>
      <Link to="/wishlist">
        <Heart />
        Favoris
      </Link>
      <Link to="/contact">Contact</Link>
    </nav>
  );
}
export function Nav() {
  const [active, set] = useState("");
  const nav = useRef<HTMLElement>(null);
  const timer = useRef<number>(0);
  const location = useLocation();
  function cancel() {
    clearTimeout(timer.current);
  }
  const close = useCallback(() => {
    cancel();
    set("");
  }, []);
  function schedule(name: string) {
    cancel();
    timer.current = window.setTimeout(() => set(name), name ? 110 : 180);
  }
  useEffect(() => {
    function outside(e: Event) {
      if (!nav.current?.contains(e.target as Node)) close();
    }
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape") {
        nav.current
          ?.querySelector<HTMLButtonElement>("[aria-expanded=true]")
          ?.focus();
        close();
      }
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape);
    window.addEventListener("resize", close);
    return () => {
      cancel();
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape);
      window.removeEventListener("resize", close);
    };
  }, [close]);
  useEffect(close, [close, location.key]);
  return (
    <nav
      ref={nav}
      className="desktop-nav"
      aria-label="Navigation principale"
      onClick={(e) => {
        if ((e.target as Element).closest("a")) close();
      }}
    >
      <NavLink to="/" onFocus={close}>
        Accueil
      </NavLink>
      {["Boutique", "Collections"].map((name, i) => {
        const expanded = active === name;
        return (
          <div
            key={name}
            className="nav-group"
            onPointerEnter={(e) => {
              if (e.pointerType === "mouse") schedule(name);
            }}
            onPointerLeave={(e) => {
              if (e.pointerType === "mouse") schedule("");
            }}
            onFocus={() => {
              cancel();
              if (active && !expanded) set("");
            }}
          >
            <button
              aria-expanded={expanded}
              aria-controls={expanded ? "panel" + i : undefined}
              onClick={() => {
                cancel();
                set(expanded ? "" : name);
              }}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  cancel();
                  set(name);
                  const parent = e.currentTarget.parentElement;
                  requestAnimationFrame(() =>
                    parent?.querySelector("a")?.focus(),
                  );
                }
              }}
            >
              {name}
              <ChevronDown size={14} />
            </button>
            {expanded && (
              <div className="mega" id={"panel" + i} onPointerEnter={cancel}>
                <div className="wrap">
                  <div>
                    <p>{name}</p>
                    <Link to={i ? "/#collections" : "/shop"}>
                      {i ? "Toutes les collections" : "Tous les produits"}{" "}
                      <ArrowUpRight size={16} />
                    </Link>
                    <Link to="/#gamme">La gamme NAFAS</Link>
                  </div>
                  {(i ? [...groups].reverse() : groups).map((g) => (
                    <div key={g.title}>
                      <p>{g.title}</p>
                      <Categories slugs={g.slugs} />
                    </div>
                  ))}
                  <Link
                    className="feature"
                    to={i ? "/collections/nettoyage" : "/collections/parfums"}
                  >
                    <img
                      src={i ? "/nafas/dashboard.jpg" : "/nafas/rond.jpg"}
                      width="624"
                      height="624"
                      alt=""
                    />
                    <span>
                      {i ? "Entretien intérieur" : "Parfums automobiles"} ↗
                    </span>
                  </Link>
                </div>
              </div>
            )}
          </div>
        );
      })}
      {catalog.product("personnalisation") && (
        <NavLink to="/nafas/personnalisation" onFocus={close}>
          Sur mesure
        </NavLink>
      )}
      <NavLink to="/about" onFocus={close}>
        À propos
      </NavLink>
    </nav>
  );
}
