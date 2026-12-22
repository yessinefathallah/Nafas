import { customMinimum } from "../config/commerce";
import { useMockApi } from "../services/api";
import { useRef, useState } from "react";
import {
  Link,
  useLocation,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { ShoppingBag } from "lucide-react";
import { Freshener } from "../components/product/Freshener";
import { Favorite } from "../components/product/ProductCard";
import {
  Options,
  Price,
  Purchase,
  useRemaining,
} from "../components/product/Purchase";
import { Container, Input, Button, Breadcrumb } from "../components/ui";
import { useInventory } from "../store/inventory";
import { productUrl } from "../services";
import { catalog } from "../services";
import { removeDesign, saveDesign, type Design } from "../services/artwork";
import { useStore } from "../store";
import type { Product } from "../types";
import { money } from "../utils";
import { Missing } from "./Catalog";

export function Range() {
  const { slug } = useParams();
  useInventory((s) => s.revision);
  const product = catalog.product(slug);
  return product?.range ? (
    <RangeProduct key={slug} product={product} />
  ) : (
    <Missing />
  );
}
function RangeProduct({ product: p }: { product: Product }) {
  const [params, setParams] = useSearchParams();
  const { state } = useLocation();
  const v =
    p.variants.find((item) => item.id === params.get("variante")) ??
    p.variants[0];
  const remaining = useRemaining(v);
  const [design, setDesign] = useState<Design>({
    cut: { shape: "Ronde", ratio: 0.8, radius: 0.1 },
    faces: {},
  });
  const [quantity, setQuantity] = useState(String(customMinimum));
  const units = Number(quantity);
  const valid =
    Number.isInteger(units) && units >= customMinimum && units <= remaining;
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const pending = useRef(false);
  async function add() {
    if (!valid || pending.current || uploading) return;
    if (!design.faces.Recto && !design.faces.Verso) {
      setError(
        "Importez une image sur le recto ou le verso avant d’ajouter votre création.",
      );
      return;
    }
    pending.current = true;
    setSaving(true);
    setError("");
    try {
      const custom = await saveDesign(design, note);
      if (
        !useStore.getState().add(v.id, Number(quantity), !!state?.move, custom)
      ) {
        await removeDesign(custom.id);
        setError("Vérifiez la quantité disponible pour ce parfum.");
      }
    } catch {
      setError(
        "Impossible d’enregistrer les images. Vérifiez vos fichiers et réessayez.",
      );
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }
  return (
    <Container className="page">
      <Breadcrumb title={p.name} />
      <section className="range-detail">
        <div>
          {p.customizable ? (
            <Freshener
              busy={uploading || saving}
              setBusy={setUploading}
              design={design}
              change={(next) => {
                setDesign(next);
                setError("");
              }}
            />
          ) : (
            <img src={p.image} alt={p.name} width="1012" height="1350" />
          )}
        </div>
        <div>
          <div className="kicker">
            {p.customizable
              ? "Création sur mesure"
              : catalog.category(p.category)?.name}
          </div>
          <div className="flex items-start justify-between gap-3">
            <h1>{p.name}</h1>
            <Favorite slug={p.slug} />
          </div>
          <Price variant={v} />
          {p.customizable && (
            <span className="text-sm">
              Prix unitaire · Dès {customMinimum} exemplaires
            </span>
          )}
          <p className="text-xs mb-5">
            {useMockApi
              ? "Prix et stock de démonstration · Commande simulée"
              : "Prix en dinars tunisiens"}
          </p>
          <p>{p.description}</p>
          <Options
            product={p}
            variant={v}
            select={(next) => {
              setParams(
                { variante: next.id },
                { replace: true, preventScrollReset: true, state },
              );
              setError("");
            }}
          />
          {p.customizable ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void add();
              }}
            >
              <div className="order-options">
                <label>
                  Quantité souhaitée
                  <Input
                    type="number"
                    min={customMinimum}
                    step={1}
                    aria-describedby="minimum"
                    disabled={remaining < customMinimum}
                    max={remaining}
                    required
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                  />
                  <small id="minimum" className="font-normal">
                    Minimum de {customMinimum} exemplaires par modèle.
                  </small>
                </label>
                <label>
                  Votre projet (facultatif)
                  <textarea
                    className="field"
                    rows={2}
                    maxLength={500}
                    placeholder="Logo, couleurs…"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                  />
                </label>
              </div>
              <p className="text-xs">
                {useMockApi
                  ? "Vos visuels restent dans ce navigateur."
                  : "Les fichiers et les instructions seront transmis à NAFAS pour la préparation de votre commande."}
              </p>
              {!valid && (
                <p className="issue" role="status">
                  {remaining < customMinimum
                    ? "Stock insuffisant pour ce parfum."
                    : "Indiquez une quantité entière entre " +
                      customMinimum +
                      " et " +
                      remaining +
                      "."}
                </p>
              )}
              <Button disabled={!valid || uploading || saving}>
                <ShoppingBag size={17} />
                {saving
                  ? "Enregistrement…"
                  : uploading
                    ? "Chargement…"
                    : remaining < customMinimum
                      ? "Stock insuffisant"
                      : "Ajouter au panier"}
                {valid && " · " + money(v.price * Number(quantity))}
              </Button>
              {error && (
                <p className="issue" role="alert">
                  {error}
                </p>
              )}
            </form>
          ) : (
            <Purchase key={v.id} variant={v} />
          )}
          {p.usage && (
            <details className="mt-6 border-t border-border py-4">
              <summary className="cursor-pointer font-semibold">
                Conseils d’utilisation
              </summary>
              <p className="mt-3">{p.usage}</p>
            </details>
          )}{" "}
        </div>
      </section>
      <div className="flex flex-wrap gap-6 my-12">
        {catalog
          .list()
          .data.filter((item) => item.slug !== p.slug)
          .map((item) => (
            <Link className="text-link" key={item.slug} to={productUrl(item)}>
              {item.name}
            </Link>
          ))}
      </div>
    </Container>
  );
}
