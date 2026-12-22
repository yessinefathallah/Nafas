import { minimumUnits } from "../config/commerce";
import { request, rest, useMockApi } from "./api";
import { useInventory, setInventory } from "../store/inventory";
import { useStore } from "../store";
import { restoreItems } from "./cart";
import { catalog, normalize } from "./index";
import { loadArtwork } from "../utils/freshener";
import type { Product } from "../types";

async function inventoryDB(save?: Product[]) {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const open = indexedDB.open("nafas-catalog", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("inventory");
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  });
  try {
    return await new Promise<Product[] | undefined>((resolve, reject) => {
      const tx = db.transaction("inventory", save ? "readwrite" : "readonly");
      const records = tx.objectStore("inventory");
      const req = save
        ? records.put(save, "products")
        : records.get("products");
      tx.oncomplete = () => resolve(save ?? req.result);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}
export async function loadInventory() {
  if (!useMockApi) {
    const { items } = await rest.products(new URLSearchParams("archived=1"));
    setInventory(items);
    return;
  }
  const products = await inventoryDB();
  if (products) setInventory(products);
  await useStore.persist.rehydrate();
}
async function commit(products: Product[]) {
  if (useMockApi) {
    await inventoryDB(products);
    setInventory(products);
  } else await loadInventory();
  const { items, favorites } = useStore.getState();
  const next = restoreItems(items);
  useStore.setState({
    items: next,
    favorites: favorites.filter((s) => catalog.product(s)),
    ...(!next.length ? { coupon: "" } : {}),
  });
  localStorage.setItem("nafas-catalog-revision", crypto.randomUUID());
}
export async function saveProduct(product: Product) {
  const products = useInventory.getState().products;
  const others = products.filter((p) => p.id !== product.id);
  if (
    others.some(
      (p) =>
        p.slug === product.slug ||
        normalize(p.name) === normalize(product.name),
    )
  )
    throw new Error("Un produit porte déjà ce nom.");
  if (others.some((p) => p.sku.toLowerCase() === product.sku.toLowerCase()))
    throw new Error("Cette référence est déjà utilisée.");
  if (!product.image) throw new Error("Ajoutez une photo au produit.");
  if (!product.name || !product.description || !product.sku || !product.option)
    throw new Error("Complétez les champs obligatoires.");
  const labels = product.variants.map((v) => normalize(v.name.trim()));
  if (labels.includes("") || new Set(labels).size !== labels.length)
    throw new Error("Donnez un nom distinct à chaque variante.");
  const variants = product.variants.map((v, i) => ({
    ...v,
    name: v.name.trim(),
    sku: product.sku + "-" + (i + 1),
    image: product.image,
    available: v.stock >= minimumUnits(product.customizable),
  }));
  const stock = variants.reduce((n, v) => n + v.stock, 0);
  const value = {
    ...product,
    variants,
    price: variants[0].price,
    stock,
    available: variants.some((v) => v.available),
  };
  if (!useMockApi) await request("POST", "/admin/products", value);
  await commit(
    others.length === products.length
      ? [...products, value]
      : products.map((p) => (p.id === product.id ? value : p)),
  );
}
export async function deleteProduct(id: string) {
  const products = useInventory.getState().products;
  if (!useMockApi)
    await request(
      "DELETE",
      "/admin/products/" +
        encodeURIComponent(id) +
        "?version=" +
        products.find((p) => p.id === id)?.version,
    );
  await commit(products.filter((p) => p.id !== id));
}
export async function productImage(file: File) {
  const image = await loadArtwork(file);
  const scale = Math.min(
    1,
    1100 / Math.max(image.naturalWidth, image.naturalHeight),
  );
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/webp", 0.88);
}
