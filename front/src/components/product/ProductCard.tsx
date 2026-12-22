import { Heart, Plus, ShoppingBag } from "lucide-react";
import { memo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import type { Product, ProductVariant } from "../../types";
import { useStore } from "../../store";
import { Dialog } from "../ui";
import { Options, Price, Purchase, useRemaining } from "./Purchase";
export function Favorite({ slug }: { slug: string }) {
  const toggle = useStore((s) => s.toggle);
  const saved = useStore((s) => s.favorites.includes(slug));
  return (
    <button
      aria-label={saved ? "Retirer des favoris" : "Ajouter aux favoris"}
      aria-pressed={saved}
      onClick={() => toggle(slug)}
    >
      <Heart size={20} fill={saved ? "currentColor" : "none"} />
    </button>
  );
}
function QuickChoice({
  product: p,
  initial,
  close,
  move,
}: {
  product: Product;
  initial: ProductVariant;
  close: () => void;
  move: boolean;
}) {
  const [variant, select] = useState(initial);
  return (
    <Dialog title={p.name} close={close} kind="quick">
      <div className="flex items-center gap-5 mb-5">
        <img className="size-24" src={variant.image} alt={variant.name} />
        <Price variant={variant} />
      </div>
      <Options product={p} variant={variant} select={select} />
      <Purchase
        key={variant.id}
        variant={variant}
        quickClose={close}
        move={move}
      />
    </Dialog>
  );
}
export const ProductCard = memo(function ProductCard({
  product: p,
  variant: v = p.variants[0],
  move = false,
  listing = false,
}: {
  product: Product;
  variant?: ProductVariant;
  move?: boolean;
  listing?: boolean;
}) {
  const [quick, setQuick] = useState(false);
  const remaining = useRemaining(v);
  const options = p.variants.length > 1;
  const navigate = useNavigate();
  const url =
    (p.range ? "/nafas/" : "/product/") +
    p.slug +
    (v !== p.variants[0] ? "?variante=" + encodeURIComponent(v.id) : "");
  function add() {
    if (p.customizable) {
      navigate(url, { state: { move } });
      return;
    }
    if (options) {
      setQuick(true);
      return;
    }
    const store = useStore.getState();
    store.add(v.id, 1, move);
  }
  return (
    <article className="product-card relative">
      <Link to={url} className="card-link">
        <div className="card-photo">
          <img src={v.image} loading="lazy" width="540" height="540" alt="" />
          <img
            className="alternate"
            src={p.images.at(-1)}
            loading="lazy"
            width="540"
            height="540"
            alt=""
          />
        </div>
        {listing ? <h2>{p.name}</h2> : <h3>{p.name}</h3>}
        <p>
          {!v.available
            ? "Épuisé"
            : options
              ? v.name + " · " + p.variants.length + " choix"
              : v.name}
        </p>
        <Price variant={v} />
      </Link>
      <div className="save">
        <Favorite slug={p.slug} />
      </div>
      {p.available && (
        <button
          className={move ? "move-to-bag" : "quick"}
          aria-label={
            (p.customizable
              ? "Personnaliser "
              : move && (options || remaining)
                ? "Déplacer au panier : "
                : options
                  ? "Choisir les options de "
                  : remaining
                    ? "Ajouter au panier : "
                    : "Voir le panier : ") + p.name
          }
          onClick={
            !options && !remaining
              ? () => useStore.getState().open("cart")
              : add
          }
        >
          {move && (
            <span>
              {p.customizable
                ? "Personnaliser"
                : !options && !remaining
                  ? "Voir le panier"
                  : "Déplacer au panier"}
            </span>
          )}
          {!options && !remaining ? (
            <ShoppingBag size={17} />
          ) : (
            <Plus size={19} />
          )}
        </button>
      )}
      {quick && (
        <QuickChoice
          move={move}
          product={p}
          initial={v}
          close={() => setQuick(false)}
        />
      )}
    </article>
  );
});
export function Grid({ products }: { products: Product[] }) {
  return (
    <div className="tiles">
      {products.map((p) => (
        <ProductCard key={p.id} product={p} />
      ))}
    </div>
  );
}
