import { useMockApi } from "../services/api";
import {
  useLayoutEffect,
  useRef,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  SlidersHorizontal,
  Search,
  X,
  ArrowRight,
} from "lucide-react";
import { catalog } from "../services";
import { discover } from "../services/discovery";
import { useStore } from "../store";
import {
  Container,
  Breadcrumb,
  Select,
  Button,
  Input,
  Drawer,
} from "../components/ui";
import { ProductCard } from "../components/product/ProductCard";
import { money } from "../utils";

export function Page({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <Container className="page">
      <Breadcrumb title={title} />
      <h1 className="mb-8">{title}</h1>
      {children}
    </Container>
  );
}
export function Missing() {
  return (
    <Container className="editorial missing">
      <div>
        <div className="kicker">Erreur 404</div>
        <h1>Page introuvable</h1>
        <p>
          Le lien est incomplet ou la page a changé d’adresse. Retrouvez les
          produits dans la boutique.
        </p>
        <Link className="button" to="/shop">
          Voir la boutique <ArrowRight size={18} />
        </Link>
        <Link className="text-link" to="/">
          Retour à l’accueil
        </Link>
      </div>
      <img
        src="/nafas/magic.jpg"
        width="624"
        height="624"
        alt="Intérieur Magic de NAFAS"
      />
    </Container>
  );
}
function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details open>
      <summary>
        {title}
        <ChevronDown size={16} />
      </summary>
      <div>{children}</div>
    </details>
  );
}
const keys = ["categorie", "min", "max", "stock", "option"];
function caption(key: string, value: string) {
  switch (key) {
    case "categorie":
      return catalog.category(value)?.name ?? value;
    case "stock":
      return "En stock";
    case "min":
      return "Dès " + money(Number(value));
    case "max":
      return "Jusqu’à " + money(Number(value));
    default:
      return value.replace(":", " · ");
  }
}
export function Catalog({
  mode = "shop",
}: {
  mode?: "shop" | "search" | "wishlist";
}) {
  const { slug } = useParams();
  const [params, setParams] = useSearchParams();
  const pending = useRef(params);
  useLayoutEffect(() => {
    pending.current = params;
  }, [params]);
  const [drawer, setDrawer] = useState(false);
  const favorites = useStore((s) =>
    mode === "wishlist" ? s.favorites : undefined,
  );
  const category = slug ? catalog.category(slug) : undefined;
  const q = params.get("q") ?? "";
  const result = useMemo(
    () => discover(params, slug, favorites),
    [params, slug, favorites],
  );
  if (slug && !category) return <Missing />;
  const { items, total, page, pages, facets } = result;
  const title =
    category?.name ??
    {
      shop: "Boutique",
      wishlist: "Mes favoris",
      search: q ? "Résultats pour « " + q + " »" : "Recherche",
    }[mode];

  const count = total + " produit" + (total === 1 ? "" : "s");
  const active = Array.from(params.entries()).filter(([key]) =>
    keys.includes(key),
  );
  function update(edit: (next: URLSearchParams) => void, stay = true) {
    const next = new URLSearchParams(pending.current);
    next.delete("page");
    edit(next);
    pending.current = next;
    setParams(next, {
      preventScrollReset: stay,
      replace: stay,
      flushSync: true,
    });
  }
  function clear() {
    update((next) => keys.forEach((k) => next.delete(k)));
  }
  function toggle(key: string, value: string) {
    update((next) =>
      next.getAll(key).includes(value)
        ? next.delete(key, value)
        : next.append(key, value),
    );
  }
  function check(key: string, value: string, label: string) {
    return (
      <label key={value}>
        <input
          type="checkbox"
          checked={params.getAll(key).includes(value)}
          onChange={() => toggle(key, value)}
        />
        {label}
      </label>
    );
  }
  const filters = (
    <div className="facets">
      {!category && (
        <Group title="Catégorie">
          {catalog.categories.map((c) => check("categorie", c.slug, c.name))}
        </Group>
      )}
      <Group title="Prix (TND)">
        <form
          key={[params.get("min"), params.get("max")].join("-")}
          onSubmit={(e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            update((next) => {
              for (const key of ["min", "max"]) {
                const val = String(data.get(key));
                if (val) next.set(key, val);
                else next.delete(key);
              }
            });
          }}
        >
          <input
            aria-label="Prix minimum"
            type="number"
            inputMode="decimal"
            min="0"
            step="0.001"
            placeholder="Min"
            name="min"
            defaultValue={params.get("min") ?? ""}
          />
          <span>–</span>
          <input
            aria-label="Prix maximum"
            type="number"
            min="0"
            inputMode="decimal"
            step="0.001"
            placeholder="Max"
            name="max"
            defaultValue={params.get("max") ?? ""}
          />
          <button aria-label="Appliquer les prix">
            <ArrowRight size={18} />
          </button>
        </form>
      </Group>
      <Group title="Disponibilité">{check("stock", "1", "En stock")}</Group>
      {Array.from(facets, ([option, values]) => (
        <Group key={option} title={option}>
          {Array.from(values, (v) => check("option", option + ":" + v, v))}
        </Group>
      ))}
    </div>
  );
  const reset = (
    <button onClick={clear} className="underline underline-offset-4 text-sm">
      Tout effacer
    </button>
  );
  function pageUrl(n: number) {
    const next = new URLSearchParams(params);
    if (n === 1) next.delete("page");
    else next.set("page", String(n));
    return { search: next.toString() };
  }
  return (
    <Container className="catalog-page">
      <nav className="trail" aria-label="Fil d’Ariane">
        <Link to="/">Accueil</Link> /{" "}
        {category && (
          <>
            <Link to="/shop">Boutique</Link> /{" "}
          </>
        )}
        <span>{title}</span>
      </nav>
      <h1>{title}</h1>
      {mode === "shop" && (
        <p className="intro">
          {category?.description ??
            "Parfums, soins et accessoires pour l’intérieur et l’extérieur de votre automobile."}
        </p>
      )}
      {mode === "search" && (
        <form
          className="result-search"
          onSubmit={(e) => {
            e.preventDefault();
            const text = String(new FormData(e.currentTarget).get("q")).trim();
            setParams({ q: text });
          }}
        >
          <Input
            key={q}
            name="q"
            defaultValue={q}
            aria-label="Rechercher dans la boutique"
            placeholder="Nom, collection ou description"
          />
          <Button aria-label="Rechercher les produits">
            <Search size={19} />
          </Button>
        </form>
      )}
      <p className="text-sm mt-5">
        {useMockApi
          ? "Catalogue de démonstration · Prix et stocks indicatifs"
          : "Prix en dinars tunisiens"}
      </p>
      <div className="catalog-tools">
        <div className="filter-title">
          <SlidersHorizontal size={17} />
          Filtres
        </div>
        <span role="status">{count}</span>
        <button className="open-filters" onClick={() => setDrawer(true)}>
          <SlidersHorizontal size={17} />
          Filtres{active.length ? " (" + active.length + ")" : ""}
        </button>
        <label>
          <span>Trier par</span>
          <Select
            aria-label="Trier par"
            value={params.get("tri") ?? ""}
            onChange={(e) =>
              update((next) =>
                e.target.value
                  ? next.set("tri", e.target.value)
                  : next.delete("tri"),
              )
            }
          >
            <option value="">En vedette</option>
            <option value="recent">Nouveautés</option>
            <option value="1">Prix croissant</option>
            <option value="-1">Prix décroissant</option>
          </Select>
          <ChevronDown size={16} />
        </label>
      </div>
      <div className="catalog-layout">
        <aside aria-label="Filtres">{filters}</aside>
        <div className="min-w-0">
          {!!active.length && (
            <div className="active-filters">
              {active.map(([key, val]) => (
                <button key={key + val} onClick={() => toggle(key, val)}>
                  {caption(key, val)}
                  <X size={14} />
                </button>
              ))}
              {reset}
            </div>
          )}
          {items.length ? (
            <div className="results-grid">
              {items.map((item) => (
                <ProductCard
                  listing
                  move={mode === "wishlist"}
                  key={item.product.id}
                  {...item}
                />
              ))}
            </div>
          ) : (
            <div className="no-results">
              <h2>
                {mode === "wishlist" && !favorites?.length
                  ? "Aucun favori pour le moment"
                  : category && !q && !active.length
                    ? "Aucun produit dans cette collection pour le moment"
                    : "Aucun produit trouvé"}
              </h2>
              <p>
                {active.length
                  ? "Élargissez votre sélection en retirant un filtre."
                  : q
                    ? "Essayez un autre mot, comme « pneu » ou « cuir »."
                    : "Explorez les collections pour découvrir nos produits."}
              </p>
              {active.length ? (
                <Button onClick={clear}>Réinitialiser les filtres</Button>
              ) : (
                <Link className="button" to="/shop">
                  Voir la boutique
                </Link>
              )}
            </div>
          )}
          {pages > 1 && (
            <nav className="pagination" aria-label="Pagination">
              {page > 1 && (
                <Link to={pageUrl(page - 1)} aria-label="Page précédente">
                  <ChevronLeft size={18} />
                </Link>
              )}
              {Array.from({ length: pages }, (_, i) => (
                <Link
                  key={i}
                  to={pageUrl(i + 1)}
                  aria-current={page === i + 1 ? "page" : undefined}
                >
                  {i + 1}
                </Link>
              ))}
              {page < pages && (
                <Link to={pageUrl(page + 1)} aria-label="Page suivante">
                  <ChevronRight size={18} />
                </Link>
              )}
            </nav>
          )}
        </div>
      </div>
      {drawer && (
        <Drawer kind="filters" title="Filtres" close={() => setDrawer(false)}>
          {filters}
          <div className="apply-filters">
            {reset}
            <Button onClick={() => setDrawer(false)}>Voir {count}</Button>
          </div>
        </Drawer>
      )}
    </Container>
  );
}
