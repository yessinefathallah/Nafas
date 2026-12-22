import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Plus, Trash2, ImagePlus } from "lucide-react";
import { catalog, normalize } from "../../services";
import {
  deleteProduct,
  saveProduct,
  productImage,
} from "../../services/inventory";
import { useInventory } from "../../store/inventory";
import { Dialog } from "../../components/ui";
import type { Product } from "../../types";
type VariantDraft = { id: string; name: string; price: string; stock: string };
const blank = (): VariantDraft => ({
  id: crypto.randomUUID(),
  name: "",
  price: "",
  stock: "",
});
export function Editor() {
  const { id } = useParams();
  const product = useInventory((s) => s.products.find((p) => p.id === id));
  if (id && !product)
    return (
      <Link to="/admin/products">
        Produit introuvable · Retour au catalogue
      </Link>
    );
  return <EditForm key={id} product={product} />;
}
function EditForm({ product: p }: { product?: Product }) {
  const navigate = useNavigate();
  const [drafts, setDrafts] = useState<VariantDraft[]>(
    () =>
      p?.variants.map((v) => ({
        id: v.id,
        name: v.name,
        price: String(v.price),
        stock: String(v.stock),
      })) ?? [{ ...blank(), name: "Standard" }],
  );
  const [image, setImage] = useState(p?.image ?? "");
  const [busy, setBusy] = useState(false);
  const [confirm, ask] = useState(false);
  const [error, report] = useState("");
  const [archived, archive] = useState(!!p?.archived);
  function update(id: string, value: Partial<VariantDraft>) {
    setDrafts((rows) =>
      rows.map((row) => (row.id === id ? { ...row, ...value } : row)),
    );
  }
  async function run(action: () => Promise<void>, notice: string) {
    setBusy(true);
    report("");
    try {
      await action();
      navigate("/admin/products", { replace: true, state: { notice } });
    } catch (e) {
      report(
        e instanceof Error && !(e instanceof DOMException)
          ? e.message
          : "Enregistrement impossible. Réessayez.",
      );
      ask(false);
    } finally {
      setBusy(false);
    }
  }
  function submit(data: FormData) {
    const get = (key: string) => String(data.get(key) ?? "").trim();
    const name = get("name"),
      description = get("description"),
      sku = get("sku").toUpperCase();
    const id = p?.id ?? crypto.randomUUID();
    const slug =
      p?.slug ??
      (normalize(name)
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "") ||
        "produit-" + id.slice(0, 8));
    const variants = drafts.map((v) => ({
      ...v,
      sku: "",
      image,
      available: Number(v.stock) > 0,
      stock: Number(v.stock),
      price: Number(v.price),
    }));
    const next: Product = {
      ...p,
      id,
      slug,
      sku,
      name,
      description,
      details: description,
      option: get("option"),
      usage: get("usage"),
      specifications: { Usage: get("short") },
      category: get("category"),
      image,
      images: image === p?.image ? p.images : [image],
      variants,
      price: variants[0].price,
      stock: 0,
      available: false,
      featured: data.has("featured"),
      bestseller: false,
      archived,
      range: true,
      customizable: p?.customizable ?? data.has("customizable"),
      createdAt: p?.createdAt ?? new Date().toISOString(),
    };
    void run(
      () => saveProduct(next),
      archived
        ? "Produit archivé."
        : p
          ? "Modifications enregistrées."
          : "Produit publié dans la boutique.",
    );
  }
  return (
    <>
      <Link to="/admin/products" className="desk-back">
        <ArrowLeft />
        Produits
      </Link>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!busy) submit(new FormData(e.currentTarget));
        }}
      >
        <div className="desk-title">
          <h1>{p ? "Modifier le produit" : "Ajouter un produit"}</h1>
          <button className="button" disabled={busy}>
            {busy ? "Chargement…" : "Enregistrer"}
          </button>
        </div>
        {error && (
          <p className="desk-error" role="alert">
            {error}
          </p>
        )}
        <div className="desk-split">
          <div>
            <section className="desk-panel">
              <h2>Informations</h2>
              <label>
                Nom du produit
                <input
                  required
                  maxLength={90}
                  name="name"
                  defaultValue={p?.name}
                />
              </label>
              <div className="desk-pair">
                <label>
                  Référence SKU
                  <input
                    required
                    name="sku"
                    maxLength={40}
                    defaultValue={p?.sku}
                  />
                </label>
                <label>
                  Collection
                  <select name="category" defaultValue={p?.category}>
                    {catalog.categories.map((c) => (
                      <option key={c.slug} value={c.slug}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <label>
                Accroche
                <input
                  name="short"
                  maxLength={95}
                  defaultValue={p?.specifications.Usage}
                />
              </label>
              <label>
                Description
                <textarea
                  name="description"
                  rows={4}
                  required
                  defaultValue={p?.description}
                />
              </label>
              <label>
                Conseils d’utilisation
                <textarea name="usage" rows={2} defaultValue={p?.usage} />
              </label>
            </section>
            <section className="desk-panel">
              <h2>Prix et stock</h2>
              <label>
                Type de variante
                <input
                  name="option"
                  required
                  defaultValue={p?.option ?? "Format"}
                />
              </label>
              {drafts.map((v, i) => (
                <div className="desk-variant" key={v.id}>
                  <label>
                    Variante {i + 1}
                    <input
                      required
                      value={v.name}
                      onChange={(e) => update(v.id, { name: e.target.value })}
                    />
                  </label>
                  <label>
                    Prix (TND)
                    <input
                      type="number"
                      step=".001"
                      min=".001"
                      required
                      value={v.price}
                      onChange={(e) => update(v.id, { price: e.target.value })}
                    />
                  </label>
                  <label>
                    Stock
                    <input
                      type="number"
                      min="0"
                      max="1000000"
                      required
                      value={v.stock}
                      onChange={(e) => update(v.id, { stock: e.target.value })}
                    />
                  </label>
                  {drafts.length > 1 && (
                    <button
                      type="button"
                      aria-label={"Retirer la variante " + (i + 1)}
                      onClick={() =>
                        setDrafts(drafts.filter((row) => row !== v))
                      }
                    >
                      <Trash2 />
                    </button>
                  )}
                </div>
              ))}
              <button
                type="button"
                className="desk-add"
                onClick={() => setDrafts([...drafts, blank()])}
              >
                <Plus />
                Ajouter une variante
              </button>
            </section>
          </div>
          <div>
            <section className="desk-panel">
              <h2>Photo du produit</h2>
              {image && (
                <img
                  className="desk-photo"
                  src={image}
                  alt="Aperçu du produit"
                />
              )}
              <label className="desk-upload">
                <ImagePlus />
                {image ? "Remplacer la photo" : "Importer une photo"}
                <input
                  type="file"
                  accept="image/jpeg,image/webp,image/png"
                  disabled={busy}
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (!file) return;
                    setBusy(true);
                    report("");
                    try {
                      setImage(await productImage(file));
                    } catch {
                      report(
                        "Utilisez une image JPG, PNG ou WebP de 10 Mo maximum.",
                      );
                    } finally {
                      setBusy(false);
                    }
                  }}
                />
              </label>
            </section>
            <section className="desk-panel">
              <h2>Publication</h2>
              <label>
                Visibilité
                <select
                  value={archived ? "hidden" : "visible"}
                  onChange={(e) => archive(e.target.value === "hidden")}
                >
                  <option value="visible">Publié</option>
                  <option value="hidden">Archivé</option>
                </select>
              </label>
              <label className="desk-check">
                <input
                  type="checkbox"
                  name="featured"
                  defaultChecked={p?.featured ?? true}
                />
                Mettre en avant
              </label>
              {!p && (
                <label className="desk-check">
                  <input name="customizable" type="checkbox" />
                  Arbre personnalisable recto et verso
                </label>
              )}
              {p?.customizable && (
                <p>Personnalisation recto et verso activée.</p>
              )}
              {p && (
                <button
                  type="button"
                  className="desk-delete"
                  onClick={() => ask(true)}
                >
                  Supprimer le produit
                </button>
              )}
            </section>
          </div>
        </div>
        <div className="desk-actions">
          <Link to="/admin/products">Annuler</Link>
          <button className="button" disabled={busy}>
            Enregistrer le produit
          </button>
        </div>
      </form>
      {confirm && p && (
        <Dialog title="Supprimer ce produit ?" close={() => ask(false)}>
          <p>
            « {p.name} » sera retiré de la boutique et des paniers. Les
            commandes passées seront conservées. Cette suppression est
            définitive.
          </p>
          <div className="desk-actions">
            <button onClick={() => ask(false)}>Annuler</button>
            <button
              disabled={busy}
              className="button"
              onClick={() =>
                run(() => deleteProduct(p.id), "Produit supprimé.")
              }
            >
              Confirmer la suppression
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}
