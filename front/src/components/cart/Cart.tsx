import { Artwork } from "./Artwork";
import { held } from "../../services/cart";
import { Minus, Plus, Trash2, ShoppingBag, ArrowRight } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { useStore } from "../../store";
import { useCart } from "../../hooks/useCart";
import { money } from "../../utils";
import { minimumUnits } from "../../config/commerce";
import { Breakdown, Promo } from "./Summary";
export function Cart({ drawer = false }: { drawer?: boolean }) {
  const cart = useCart();
  const { lines, subtotal, discount, code, rates } = cart;
  const { change, clear, apply, open } = useStore.getState();
  const [confirm, setConfirm] = useState(false);
  if (!lines.length)
    return (
      <div className="empty-bag">
        <ShoppingBag size={36} />
        <h2>Votre panier est vide</h2>
        <Link className="button" to="/shop">
          Découvrir la boutique <ArrowRight size={18} />
        </Link>
      </div>
    );
  const net = Math.round((subtotal - discount) * 1000) / 1000;
  return (
    <div className={drawer ? "bag" : "bag bag-page"}>
      <div>
        <ul>
          {lines.map(
            ({
              product: p,
              variant: v,
              quantity: q,
              subtotal,
              customization,
            }) => {
              const key = customization?.id ?? v.id;
              const limit = v.stock - held(cart.items, v.id) + q;
              const url =
                (p.range ? "/nafas/" : "/product/") +
                p.slug +
                "?variante=" +
                v.id;
              return (
                <li key={key} className="bag-item">
                  <Link to={url}>
                    <img width="96" height="96" src={v.image} alt={p.name} />
                  </Link>
                  <div>
                    <Link className="font-semibold" to={url}>
                      {p.name}
                    </Link>
                    <p>{v.name}</p>
                    {customization && <Artwork custom={customization} />}
                    <p>{money(v.price)} l’unité</p>
                    <div className="bag-controls">
                      <div>
                        <button
                          aria-label={"Réduire " + p.name}
                          disabled={q <= minimumUnits(p.customizable)}
                          onClick={() => change(key, -1)}
                        >
                          <Minus size={15} />
                        </button>
                        <output>{q}</output>
                        <button
                          aria-label={"Augmenter " + p.name}
                          disabled={q >= limit}
                          onClick={() => change(key, 1)}
                        >
                          <Plus size={15} />
                        </button>
                      </div>
                      <button
                        aria-label={"Retirer " + p.name}
                        onClick={() => change(key, -q)}
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                    {q >= limit && (
                      <p role="status">Quantité maximale atteinte</p>
                    )}
                  </div>
                  <strong>{money(subtotal)}</strong>
                </li>
              );
            },
          )}
        </ul>
        {!drawer &&
          (confirm ? (
            <div className="clear-bag">
              Vider le panier ?{" "}
              <button
                onClick={() => {
                  clear();
                  setConfirm(false);
                }}
              >
                Confirmer
              </button>
              <button onClick={() => setConfirm(false)}>Annuler</button>
            </div>
          ) : (
            <button className="text-link" onClick={() => setConfirm(true)}>
              Vider le panier
            </button>
          ))}
      </div>
      <div className="bag-summary">
        {rates.freeEnabled && rates.showProgress && rates.standard > 0 && (
          <div className="shipping">
            {net >= rates.freeFrom ? (
              "Livraison standard offerte"
            ) : (
              <>
                Encore <strong>{money(rates.freeFrom - net)}</strong> pour la
                livraison standard offerte.
              </>
            )}
            <progress
              aria-label="Livraison offerte"
              max={rates.freeFrom}
              value={Math.min(net, rates.freeFrom)}
            />
          </div>
        )}
        <Promo code={code} onChange={apply} />
        <Breakdown totals={cart} estimate />
        <Link to="/checkout" className="button w-full">
          Passer la commande <ArrowRight size={18} />
        </Link>
        <div className="bag-links">
          {drawer ? (
            <>
              <Link to="/cart">Voir le panier</Link>
              <button onClick={() => open(null)}>Continuer mes achats</button>
            </>
          ) : (
            <Link to="/shop">Continuer mes achats</Link>
          )}
        </div>
      </div>
    </div>
  );
}
