import { useState } from "react";
import { saveShipping, useRates } from "../../services/shipping";
import { money } from "../../utils";
import type { ShippingSettings } from "../../config/commerce";
export function Shipping() {
  const rates = useRates();
  const [draft, edit] = useState<ShippingSettings | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const values = draft ?? rates;
  function change(patch: Partial<ShippingSettings>) {
    edit({ ...values, ...patch });
    setNotice("");
    setError("");
  }
  function price(key: "standard" | "express" | "freeFrom", label: string) {
    return (
      <label>
        {label} (TND)
        <input
          required
          type="number"
          min={key === "freeFrom" ? 0.001 : 0}
          step=".001"
          max="1000000"
          inputMode="decimal"
          value={Number.isFinite(values[key]) ? values[key] : ""}
          onChange={(e) => change({ [key]: e.target.valueAsNumber })}
        />
      </label>
    );
  }
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (saving || !draft) return;
        setSaving(true);
        setError("");
        try {
          await saveShipping(values);
          edit(null);
          setNotice(
            "Tarifs enregistrés. Les commandes déjà passées conservent leurs frais de livraison.",
          );
        } catch {
          setError(
            "Impossible d’enregistrer les tarifs. Vérifiez les montants et votre connexion.",
          );
        } finally {
          setSaving(false);
        }
      }}
    >
      <div className="desk-title">
        <h1>Livraison</h1>
        <button className="button" disabled={!draft || saving}>
          {saving ? "Enregistrement…" : "Enregistrer"}
        </button>
      </div>
      {notice && (
        <p className="desk-success" role="status">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="desk-error">
          {error}
        </p>
      )}
      <fieldset className="desk-split" disabled={saving}>
        <div>
          <section className="desk-panel">
            <h2>Frais de livraison</h2>
            <div className="desk-pair">
              {price("standard", "Livraison standard")}
              {price("express", "Livraison express")}
            </div>
            <p className="desk-note">
              Ces frais s’appliquent par commande. Saisissez 0 pour offrir un
              mode de livraison.
            </p>
          </section>
          <section className="desk-panel">
            <h2>Livraison standard offerte</h2>
            <label className="desk-check">
              <input
                type="checkbox"
                checked={values.freeEnabled}
                onChange={(e) =>
                  change({
                    freeEnabled: e.target.checked,
                    freeFrom:
                      values.freeFrom > 0 ? values.freeFrom : rates.freeFrom,
                  })
                }
              />
              Activer la gratuité à partir d’un montant minimum
            </label>
            {values.freeEnabled && (
              <>
                {price("freeFrom", "Montant minimum")}
                <p className="desk-note">
                  Le seuil est calculé après remise. Le tarif express reste
                  fixe.
                </p>
                <label className="desk-check">
                  <input
                    type="checkbox"
                    checked={values.showProgress}
                    onChange={(e) => change({ showProgress: e.target.checked })}
                  />
                  Afficher la progression dans le panier
                </label>
              </>
            )}
          </section>
        </div>
        <div>
          <section className="desk-panel">
            <h2>Tarifs en vigueur</h2>
            <dl className="breakdown">
              <div>
                <dt>Standard</dt>
                <dd>{money(rates.standard)}</dd>
              </div>
              <div>
                <dt>Express</dt>
                <dd>{money(rates.express)}</dd>
              </div>
            </dl>
            {rates.standard > 0 && rates.freeEnabled && (
              <p className="desk-note">
                Livraison standard offerte dès {money(rates.freeFrom)}.
              </p>
            )}
          </section>
          {draft && (
            <button
              type="button"
              className="underline underline-offset-4"
              onClick={() => {
                edit(null);
                setError("");
              }}
            >
              Annuler les modifications
            </button>
          )}
        </div>
      </fieldset>
    </form>
  );
}
