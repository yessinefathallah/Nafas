import { useState, useEffect } from "react";
import { Pencil, TicketPercent } from "lucide-react";
import {
  codeFormat,
  normalizeCode,
  couponStatus,
  type CouponInput,
  type Coupon,
} from "../../config/coupons";
import { listCoupons, saveCoupon } from "../../services/coupons";

export function Coupons() {
  const [rows, setRows] = useState<Coupon[]>();
  const [editing, edit] = useState<Coupon>();
  const [busy, setBusy] = useState(false);
  const [error, report] = useState("");
  const [message, notify] = useState("");
  const [formVersion, resetForm] = useState(0);
  useEffect(() => {
    if (busy) return;
    let active = true;
    function refresh() {
      void listCoupons()
        .then((data) => {
          if (active) setRows(data);
        })
        .catch(() => {
          if (active)
            report("Impossible de charger les codes. Rechargez la page.");
        });
    }
    refresh();
    const timer = window.setInterval(refresh, 30000);
    window.addEventListener("focus", refresh);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [busy]);
  async function save(coupon: CouponInput, create = false) {
    if (busy) return;
    setBusy(true);
    report("");
    notify("");
    try {
      const result = await saveCoupon(coupon, create);
      setRows((current) =>
        create
          ? [result, ...(current ?? [])]
          : current?.map((c) => (c.code === result.code ? result : c)),
      );
      edit(undefined);
      if (create) resetForm((v) => v + 1);
      notify(
        "Code " +
          result.code +
          (result.active
            ? " · " +
              couponStatus(result) +
              " · " +
              result.percent.toLocaleString("fr-FR") +
              " % de remise."
            : " désactivé."),
      );
    } catch (e) {
      report(e instanceof Error ? e.message : "Enregistrement impossible.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="desk-title">
        <h1>Codes promo</h1>
      </div>
      {message && (
        <p className="desk-success" role="status">
          {message}
        </p>
      )}
      {error && (
        <p className="desk-error" role="alert">
          {error}
        </p>
      )}
      <div className="desk-split coupon-layout">
        <section className="desk-panel">
          <h2>Mes codes</h2>
          {!rows && !error && <p role="status">Chargement…</p>}
          {rows?.length === 0 && (
            <p className="desk-empty">Aucun code pour le moment.</p>
          )}
          {rows?.map((c) => (
            <article className="coupon-row" key={c.code}>
              <div>
                <strong>{c.code}</strong>
                <small
                  className="desk-status"
                  data-muted={couponStatus(c) !== "Actif"}
                >
                  {couponStatus(c)}
                </small>
                <span className="coupon-meta">
                  {c.uses}
                  {c.usageLimit !== null ? " / " + c.usageLimit : ""}{" "}
                  utilisation{(c.usageLimit ?? c.uses) > 1 ? "s" : ""}
                  {c.usageLimit === null ? " · Sans limite" : ""}
                </span>
                <span className="coupon-meta">
                  {c.expiresOn ? (
                    <>
                      Fin le{" "}
                      <time dateTime={c.expiresOn}>
                        {c.expiresOn.split("-").reverse().join("/")}
                      </time>
                    </>
                  ) : (
                    "Sans expiration"
                  )}
                </span>
              </div>
              <strong>{c.percent.toLocaleString("fr-FR")} %</strong>
              <div className="flex gap-4 items-center">
                <button
                  type="button"
                  aria-label={"Modifier " + c.code}
                  disabled={busy}
                  onClick={() => {
                    report("");
                    notify("");
                    edit(c);
                    document
                      .getElementById("coupon-editor")
                      ?.scrollIntoView({ block: "nearest" });
                    document
                      .getElementById("coupon-editor")
                      ?.focus({ preventScroll: true });
                  }}
                >
                  <Pencil />
                </button>
                <button
                  type="button"
                  aria-label={(c.active ? "Désactiver " : "Activer ") + c.code}
                  disabled={busy || !!editing}
                  onClick={() => save({ ...c, active: !c.active })}
                >
                  {c.active ? "Désactiver" : "Activer"}
                </button>
              </div>
            </article>
          ))}
        </section>
        <section className="desk-panel" id="coupon-editor" tabIndex={-1}>
          <h2>{editing ? "Modifier le code" : "Créer un code"}</h2>
          <form
            key={editing?.code ?? "new:" + formVersion}
            onSubmit={(e) => {
              e.preventDefault();
              const form = new FormData(e.currentTarget);
              const code = normalizeCode(String(form.get("code")));
              if (!codeFormat.test(code)) {
                report(
                  "Utilisez des lettres de A à Z, des chiffres, des tirets ou des tirets bas.",
                );
                return;
              }
              void save(
                {
                  code,
                  percent: Number(form.get("percent")),
                  active: form.has("active"),
                  expiresOn: String(form.get("expiresOn")) || null,
                  usageLimit: form.get("usageLimit")
                    ? Number(form.get("usageLimit"))
                    : null,
                },
                !editing,
              );
            }}
          >
            <fieldset disabled={busy || !rows}>
              <label>
                Code promotionnel
                <input
                  name="code"
                  className="uppercase"
                  placeholder="EX. ETE15"
                  required
                  maxLength={40}
                  autoComplete="off"
                  readOnly={!!editing}
                  defaultValue={editing?.code}
                />
              </label>
              <label>
                Remise (%)
                <input
                  name="percent"
                  type="number"
                  inputMode="decimal"
                  min=".01"
                  max="100"
                  step=".01"
                  placeholder="15"
                  required
                  defaultValue={editing?.percent}
                />
              </label>
              <label>
                Date d’expiration
                <input
                  type="date"
                  name="expiresOn"
                  defaultValue={editing?.expiresOn ?? ""}
                  aria-describedby="expiry-help"
                />
              </label>
              <p className="desk-note" id="expiry-help">
                Jour inclus, heure de Tunis. Laissez vide pour une durée
                illimitée.
              </p>
              <label>
                Limite d’utilisations
                <input
                  name="usageLimit"
                  type="number"
                  inputMode="numeric"
                  step="1"
                  min="1"
                  placeholder="Sans limite"
                  defaultValue={editing?.usageLimit ?? ""}
                  aria-describedby="limit-help"
                />
              </label>
              <p className="desk-note" id="limit-help">
                Total pour tous les clients. Chaque commande enregistrée compte
                une fois, même si elle est ensuite annulée. Les simulations sont
                exclues.
              </p>
              <label className="desk-check">
                <input
                  type="checkbox"
                  name="active"
                  defaultChecked={editing?.active ?? true}
                />
                Code actif
              </label>
              <button className="button w-full">
                <TicketPercent />
                {busy
                  ? "Enregistrement…"
                  : editing
                    ? "Enregistrer"
                    : "Créer le code"}
              </button>
              {editing && (
                <button
                  className="mt-4 underline"
                  type="button"
                  onClick={() => {
                    edit(undefined);
                    report("");
                  }}
                >
                  Annuler
                </button>
              )}
            </fieldset>
          </form>
          <p className="desk-note">
            Un seul code par commande. La remise s’applique aux articles avant
            le calcul des frais de livraison.
          </p>
        </section>
      </div>
    </>
  );
}
