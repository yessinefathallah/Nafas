import { useMockApi, request } from "../../services/api";
import { loadInventory } from "../../services/inventory";
import { useState, useEffect } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Download, ZoomIn } from "lucide-react";
import { stages, type Stage, type Order } from "../../types";
import { useStore } from "../../store";
import { orderContact } from "../../services/orders";
import { readDesign, sides } from "../../services/artwork";
import { deliveryLabels, paymentLabels } from "../../config/commerce";
import { money } from "../../utils";
import { Breakdown } from "../../components/cart/Summary";
import { Dialog } from "../../components/ui";
function Face({
  side,
  file,
  preview,
}: {
  side: string;
  file: File;
  preview: string;
}) {
  const [url, setUrl] = useState("");
  const [open, set] = useState(false);
  useEffect(() => {
    const objectUrl = URL.createObjectURL(file);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);
  return (
    <div className="desk-face">
      <h3>{side}</h3>
      <button
        type="button"
        onClick={() => set(true)}
        aria-label={"Agrandir " + side}
      >
        <img src={url || undefined} alt={"Original " + side} />
        <ZoomIn />
      </button>
      <small>
        {file.name} · {Math.ceil(file.size / 1024)} Ko
      </small>
      <a href={url} download={file.name}>
        <Download />
        Original
      </a>
      <a href={preview} download={"NAFAS-" + side + ".webp"}>
        <Download />
        Aperçu
      </a>
      {open && (
        <Dialog title={side} close={() => set(false)} kind="proof">
          <div className="desk-proof">
            <figure>
              <figcaption>Fichier original</figcaption>
              <img src={url} alt={side} />
            </figure>
            <figure>
              <figcaption>Aperçu du cadrage</figcaption>
              <img src={preview} alt={"Aperçu " + side} />
            </figure>
          </div>
        </Dialog>
      )}
    </div>
  );
}
function Artwork({ id }: { id: string }) {
  const [design, set] = useState<Awaited<ReturnType<typeof readDesign>> | null>(
    null,
  );
  useEffect(() => {
    let active = true;
    readDesign(id)
      .then((d) => {
        if (active) set(d);
      })
      .catch(() => {
        if (active) set(undefined);
      });
    return () => {
      active = false;
    };
  }, [id]);
  if (design === null) return <p role="status">Chargement des fichiers…</p>;
  if (!design) return <p role="alert">Fichiers indisponibles.</p>;
  return (
    <div className="desk-design">
      <strong>Forme · {design.cut.shape}</strong>
      {design.cut.shape === "Sur mesure" && (
        <p>
          Rapport largeur / hauteur {design.cut.ratio} · Arrondi{" "}
          {Math.round(design.cut.radius * 100)} %
        </p>
      )}
      {design.note && <p className="whitespace-pre-wrap">{design.note}</p>}
      <div className="desk-pair">
        {sides.map((side) => {
          const face = design.faces[side];
          return face ? (
            <Face
              key={side}
              side={side}
              file={face.file}
              preview={face.preview}
            />
          ) : (
            <div key={side}>
              <h3>{side}</h3>
              <p>Aucun fichier fourni</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
function Confirmation({ order }: { order: Order }) {
  const [busy, setBusy] = useState(false);
  const [error, report] = useState("");
  const mail = order.confirmation;
  if (!mail) return null;
  const labels = {
    pending: "En attente d’envoi",
    sending: "Envoi en cours",
    accepted: "Envoi accepté par le service e-mail",
    failed: "Échec de l’envoi",
    cancelled: "Envoi annulé",
  };
  return (
    <section className="desk-panel">
      <h2>Confirmation par e-mail</h2>
      <p className="desk-status" data-muted={mail.state !== "accepted"}>
        {labels[mail.state]}
      </p>
      {mail.state === "failed" && order.stage !== "Annulée" && (
        <>
          <p className="mt-2">{mail.error}</p>
          <button
            className="desk-add underline"
            disabled={busy}
            onClick={async () => {
              if (busy) return;
              setBusy(true);
              report("");
              try {
                await request(
                  "POST",
                  "/admin/orders/" +
                    encodeURIComponent(order.id) +
                    "/retry-email",
                  {},
                );
                useStore.setState((s) => ({
                  orders: s.orders.map((o) =>
                    o.id === order.id
                      ? { ...o, confirmation: { state: "pending" as const } }
                      : o,
                  ),
                }));
              } catch (e) {
                report(e instanceof Error ? e.message : "Envoi impossible.");
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? "En cours…" : "Réessayer l’envoi"}
          </button>
          {error && <p role="alert">{error}</p>}
        </>
      )}
    </section>
  );
}
export function OrderView() {
  const { id } = useParams();
  const o = useStore((s) => s.orders.find((item) => item.id === id));
  const [busy, saving] = useState(false);
  const [notice, set] = useState("");
  if (!o)
    return (
      <Link to="/admin/orders">
        Commande introuvable · Retour aux commandes
      </Link>
    );
  const c = orderContact(o.id);
  return (
    <>
      <Link className="desk-back" to="/admin/orders">
        <ArrowLeft />
        Commandes
      </Link>
      <div className="desk-title">
        <h1>{o.id}</h1>
        <span>
          {new Date(o.createdAt).toLocaleString("fr-FR")}
          {o.status === "simulation" ? " · Simulation" : ""}
        </span>
      </div>
      <div className="desk-split desk-order">
        <div>
          <section className="desk-panel">
            <h2>Articles et visuels</h2>
            {o.lines.map((l, i) => (
              <article key={i} className="desk-line">
                <div className="desk-name">
                  <img src={l.image} alt="" />
                  <div>
                    <strong>{l.name}</strong>
                    <small>
                      {l.variant} · {l.sku ?? o.items[i]?.variantId}
                    </small>
                    <small>
                      {l.quantity} × {money(l.price)}
                    </small>
                  </div>
                  <strong className="ms-auto">
                    {money(l.quantity * l.price)}
                  </strong>
                </div>
                {l.customization && (
                  <Artwork key={l.customization.id} id={l.customization.id} />
                )}
              </article>
            ))}
            <Breakdown totals={o} />
          </section>
        </div>
        <div>
          <section className="desk-panel">
            <label>
              Statut de la commande
              <select
                value={o.stage ?? "Nouvelle"}
                disabled={
                  busy ||
                  (!useMockApi &&
                    (o.status === "simulation" ||
                      o.stage === "Livrée" ||
                      o.stage === "Annulée"))
                }
                onChange={async (e) => {
                  const stage = e.target.value as Stage;
                  saving(true);
                  try {
                    if (!useMockApi) {
                      await request("PATCH", "/admin/orders/" + o.id, {
                        stage,
                      });
                      void loadInventory().catch(() => {});
                    }
                    useStore.getState().updateStage(o.id, stage);
                    set("Statut enregistré.");
                  } catch {
                    set("Modification impossible. Vérifiez la commande.");
                  } finally {
                    saving(false);
                  }
                }}
              >
                {stages.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <p role="status">{notice}</p>
          </section>
          <Confirmation order={o} />
          <section className="desk-panel">
            <h2>Client et livraison</h2>
            {c ? (
              <>
                <strong>
                  {c.firstName} {c.lastName}
                </strong>
                <p>
                  <a href={"mailto:" + c.email}>{c.email}</a>
                  <br />
                  <a href={"tel:" + c.phone}>{c.phone}</a>
                </p>
                <h3>Adresse</h3>
                <p>
                  {c.street}
                  <br />
                  {c.postalCode} {c.city}, {c.governorate}
                </p>
                {c.instructions && (
                  <>
                    <h3>Instructions</h3>
                    <p className="whitespace-pre-wrap">{c.instructions}</p>
                  </>
                )}
              </>
            ) : (
              <p>
                Coordonnées indisponibles. Elles restent uniquement en mémoire
                dans l’onglet où la commande a été passée, jusqu’au
                rechargement.
              </p>
            )}
            <h3>Livraison</h3>
            <p>{deliveryLabels[o.delivery]}</p>
            <h3>Paiement</h3>
            <p>{paymentLabels[o.payment]}</p>
            {o.code && (
              <p>
                Code promo · {o.code}
                {o.couponPercent
                  ? " · " + o.couponPercent.toLocaleString("fr-FR") + " %"
                  : ""}
              </p>
            )}
          </section>
        </div>
      </div>
    </>
  );
}
