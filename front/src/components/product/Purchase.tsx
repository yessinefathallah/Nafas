import { Minus, Plus, ShoppingBag } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import type { Product, ProductVariant } from "../../types";
import { useStore } from "../../store";
import { held } from "../../services/cart";
import { money } from "../../utils";
import { Button } from "../ui";

export function Price({ variant: v }: { variant: ProductVariant }) {
  return (
    <div className="prices">
      <span>{money(v.price)}</span>
      {v.originalPrice && <del>{money(v.originalPrice)}</del>}
    </div>
  );
}
export function Options({
  product: p,
  variant: v,
  select,
}: {
  product: Product;
  variant: ProductVariant;
  select: (variant: ProductVariant) => void;
}) {
  return (
    <fieldset className="options">
      <legend>
        {p.option}
        {p.variants.length === 1 ? " · " + v.name : ""}
      </legend>
      {p.variants.length > 1 &&
        p.variants.map((item) => (
          <label key={item.id} className={!item.available ? "sold" : ""}>
            <input
              type="radio"
              name={p.id}
              checked={item.id === v.id}
              onChange={() => select(item)}
            />
            <span>
              {item.name}
              {!item.available && <span className="sr-only"> — Épuisé</span>}
            </span>
          </label>
        ))}
    </fieldset>
  );
}
export function useRemaining(v: ProductVariant) {
  const reserved = useStore((s) => held(s.items, v.id));
  return Math.max(0, v.stock - reserved);
}
export function Purchase({
  variant: v,
  quickClose,
  move = false,
}: {
  variant: ProductVariant;
  quickClose?: () => void;
  move?: boolean;
}) {
  const [requested, set] = useState(1);
  const navigate = useNavigate();
  const row = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (quickClose || !row.current) return;
    const observer = new IntersectionObserver(
      ([entry]) => setVisible(entry.intersectionRatio >= 0.5),
      { rootMargin: "-70px 0px -76px", threshold: 0.5 },
    );
    observer.observe(row.current);
    return () => observer.disconnect();
  }, [quickClose]);
  const remaining = useRemaining(v);
  const qty = Math.min(requested, remaining || 1);
  const label = !v.available
    ? "Épuisé"
    : !remaining
      ? "Stock déjà au panier"
      : move
        ? "Déplacer au panier"
        : "Ajouter au panier";
  function buy(direct = false) {
    if (!remaining) return;
    if (direct) {
      navigate(
        "/checkout?" +
          new URLSearchParams({ achat: v.id, quantite: String(qty) }),
      );
      return;
    }
    const store = useStore.getState();
    store.add(v.id, qty, move);
    quickClose?.();
  }
  return (
    <div className="purchase">
      <p role="status" className="availability">
        {!v.available
          ? "Rupture de stock"
          : remaining
            ? remaining + " en stock"
            : "Quantité maximale dans le panier"}
      </p>
      <div className="buy-row" ref={row}>
        <div className="quantity" role="group" aria-label="Quantité">
          <button
            aria-label="Diminuer la quantité"
            disabled={qty <= 1}
            onClick={() => set(qty - 1)}
          >
            <Minus size={16} />
          </button>
          <output>{qty}</output>
          <button
            aria-label="Augmenter la quantité"
            disabled={qty >= remaining}
            onClick={() => set(qty + 1)}
          >
            <Plus size={16} />
          </button>
        </div>
        <Button disabled={!remaining} onClick={() => buy()}>
          <ShoppingBag size={18} />
          {label}
        </Button>
      </div>
      {!quickClose && (
        <>
          <Button
            className="buy-now"
            disabled={!remaining}
            onClick={() => buy(true)}
          >
            Acheter maintenant
          </Button>
          <div className="mobile-buy" hidden={visible}>
            <span>{money(v.price * qty)}</span>
            <Button disabled={!remaining} onClick={() => buy()}>
              {label}
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
