import { Artwork } from "./Artwork";
import { useState } from "react";
import { X } from "lucide-react";
import type { ReceiptLine, Totals } from "../../types";
import { money } from "../../utils";
import { verifyCoupon, usePercentage } from "../../services/coupons";
import { Button, Input } from "../ui";
export function Promo({
  code,
  onChange,
}: {
  code: string;
  onChange: (code: string) => void;
}) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const percent = usePercentage(code);
  return (
    <div className="promo">
      {code ? (
        <div role="status">
          {percent
            ? "Code " +
              code +
              " appliqué · " +
              percent.toLocaleString("fr-FR") +
              " %"
            : "Code " + code + " indisponible"}
          <button aria-label="Retirer le code" onClick={() => onChange("")}>
            <X size={16} />
          </button>
        </div>
      ) : (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy) return;
            const value = String(new FormData(e.currentTarget).get("code"));
            setBusy(true);
            setError("");
            try {
              const match = await verifyCoupon(value);
              if (match) onChange(match.code);
              else
                setError("Ce code est invalide, désactivé, expiré ou épuisé.");
            } catch {
              setError("Vérification impossible. Réessayez.");
            } finally {
              setBusy(false);
            }
          }}
        >
          <Input
            name="code"
            maxLength={40}
            required
            disabled={busy}
            placeholder="Code promotionnel"
            aria-label="Code promotionnel"
            autoComplete="off"
            onChange={() => setError("")}
          />
          <Button disabled={busy}>
            {busy ? "Vérification…" : "Appliquer"}
          </Button>
        </form>
      )}
      {error && (
        <p role="alert" className="issue">
          {error}
        </p>
      )}
    </div>
  );
}
export function Breakdown({
  totals: t,
  estimate = false,
}: {
  totals: Totals;
  estimate?: boolean;
}) {
  return (
    <dl className="breakdown" aria-live="polite">
      <div>
        <dt>Sous-total</dt>
        <dd>{money(t.subtotal)}</dd>
      </div>
      <div>
        <dt>Livraison{estimate ? " estimée" : ""}</dt>
        <dd>{t.shipping ? money(t.shipping) : "Offerte"}</dd>
      </div>
      {(!estimate || t.discount > 0) && (
        <div>
          <dt>Remise {t.code}</dt>
          <dd>
            {t.discount ? "− " : ""}
            {money(t.discount)}
          </dd>
        </div>
      )}
      <div>
        <dt>Total{estimate ? " estimé" : ""}</dt>
        <dd>{money(t.total)}</dd>
      </div>
    </dl>
  );
}
export function Lines({ lines }: { lines: ReceiptLine[] }) {
  return (
    <ul className="receipt">
      {lines.map((l, i) => (
        <li key={i}>
          <img src={l.image} alt="" width="64" height="64" />
          <div>
            <strong>{l.name}</strong>
            <p>
              {l.variant} × {l.quantity}
            </p>
            {l.customization && <Artwork custom={l.customization} />}
          </div>
          <span>{money(l.price * l.quantity)}</span>
        </li>
      ))}
    </ul>
  );
}
