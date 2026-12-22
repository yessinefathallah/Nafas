import { useState, useEffect } from "react";
import { Navigate, Link, useParams, useSearchParams } from "react-router-dom";
import { ZoomIn, ChevronDown } from "lucide-react";
import { catalog } from "../services";
import type { Product, ProductVariant } from "../types";
import { Container, Dialog } from "../components/ui";
import { Grid, Favorite } from "../components/product/ProductCard";
import { Options, Purchase, Price } from "../components/product/Purchase";
import { Missing } from "./Catalog";

function Gallery({
  product: p,
  variant: v,
}: {
  product: Product;
  variant: ProductVariant;
}) {
  const [zoom, setZoom] = useState(false);
  const [index, setIndex] = useState(0);
  const images = [
    v.image,
    ...p.images.filter(
      (src) => !p.variants.some((variant) => variant.image === src),
    ),
  ];
  const alt = p.name + " · " + v.name;
  return (
    <div className="gallery">
      <button
        className="main-photo"
        aria-label="Agrandir la photo"
        onClick={() => setZoom(true)}
      >
        <img
          width="640"
          height="640"
          src={images[index]}
          alt={alt}
          fetchPriority="high"
        />
        <ZoomIn size={21} />
      </button>
      <div className="thumbs">
        {images.map((src, i) => (
          <button
            key={src}
            aria-label={"Photo " + (i + 1)}
            aria-pressed={index === i}
            onClick={() => setIndex(i)}
          >
            <img width="76" height="76" src={src} alt="" />
          </button>
        ))}
      </div>
      {zoom && (
        <Dialog title={alt} kind="zoom" close={() => setZoom(false)}>
          <div className="zoom-frame" tabIndex={0}>
            <img src={images[index]} alt={alt} />
          </div>
        </Dialog>
      )}
    </div>
  );
}
function recentProducts(slug: string) {
  try {
    const history: unknown = JSON.parse(
      localStorage.getItem("nafas-recent") ?? "[]",
    );
    return Array.isArray(history)
      ? history
          .filter((s) => s !== slug)
          .map((s) => catalog.product(s))
          .filter((p): p is Product => !!p)
          .slice(0, 4)
      : [];
  } catch {
    return [];
  }
}
function Detail({ product: p }: { product: Product }) {
  const [params, setParams] = useSearchParams();
  const v =
    p.variants.find((v) => v.id === params.get("variante")) ?? p.variants[0];
  const category = catalog.category(p.category)!;
  const [recent] = useState(() => recentProducts(p.slug));
  useEffect(() => {
    try {
      localStorage.setItem(
        "nafas-recent",
        JSON.stringify([p.slug, ...recent.map((p) => p.slug)]),
      );
    } catch {
      /* Storage may be disabled. */
    }
  }, [p.slug, recent]);
  function select(item: ProductVariant) {
    setParams(
      { variante: item.id },
      { replace: true, preventScrollReset: true, flushSync: true },
    );
  }
  const sections = [
    ["Description", <p>{p.details}</p>],
    [
      "Caractéristiques",
      <dl>
        {Object.entries({
          ...p.specifications,
          [p.option]: v.name,
          SKU: v.sku,
        }).map(([key, val]) => (
          <div className="flex justify-between gap-4" key={key}>
            <dt>{key}</dt>
            <dd>{val}</dd>
          </div>
        ))}
      </dl>,
    ],
    ["Conseils d’utilisation", <p>{p.usage}</p>],
    [
      "Livraison et retours",
      <p>
        La boutique est en préouverture. Les commandes sont simulées.{" "}
        <Link className="underline" to="/infos/livraison">
          Consulter les modalités
        </Link>
      </p>,
    ],
  ] as const;
  return (
    <Container className="detail-page">
      <nav className="trail" aria-label="Fil d’Ariane">
        <Link to="/">Accueil</Link> / <Link to="/shop">Boutique</Link> /{" "}
        <Link to={"/collections/" + p.category}>{category.name}</Link> /{" "}
        <span>{p.name}</span>
      </nav>
      <div className="detail-layout">
        <Gallery key={v.id} product={p} variant={v} />
        <div className="product-info">
          <Link className="category-name" to={"/collections/" + p.category}>
            {category.name}
          </Link>
          <div className="flex justify-between items-center gap-3">
            <h1>{p.name}</h1>
            <Favorite slug={p.slug} />
          </div>
          <Price variant={v} />
          <p className="short-copy">{p.description}</p>
          <Options product={p} variant={v} select={select} />
          <Purchase key={v.id} variant={v} />
          {sections.map(([label, body]) => (
            <details key={label}>
              <summary>
                {label}
                <ChevronDown size={17} />
              </summary>
              {body}
            </details>
          ))}
        </div>
      </div>
      <section className="section">
        <h2 className="mb-7">Dans la même collection</h2>
        <Grid products={catalog.related(p)} />
      </section>
      {!!recent.length && (
        <section className="section">
          <h2 className="mb-7">Consultés récemment</h2>
          <Grid products={recent} />
        </section>
      )}
    </Container>
  );
}
export function ProductPage() {
  const { slug } = useParams();
  const product = catalog.product(slug);
  if (product?.range)
    return <Navigate replace to={"/nafas/" + slug + location.search} />;
  return product ? <Detail key={slug} product={product} /> : <Missing />;
}
