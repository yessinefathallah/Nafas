import { useMockApi, request, baseUrl } from "./api";
import { drawFace, type Cut, type Face } from "../utils/freshener";
import type { Customization } from "../types";
export const sides = ["Recto", "Verso"] as const;
export type Side = (typeof sides)[number];
export type Design = { cut: Cut; faces: Partial<Record<Side, Face>> };
interface SavedDesign {
  // Historical orders can contain retired shapes.
  cut: Omit<Cut, "shape"> & { shape: string };
  note: string;
  faces: Partial<Record<Side, Omit<Face, "image"> & { preview: string }>>;
}
function database() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open("nafas-artwork", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("designs");
    req.onerror = () => reject(req.error);
    req.onsuccess = () => resolve(req.result);
  });
}
async function transaction<T>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T>,
) {
  const db = await database();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction("designs", mode);
      const request = action(tx.objectStore("designs"));
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}
export const readDesign = (id: string) =>
  !useMockApi
    ? remoteDesign(id)
    : transaction<SavedDesign | undefined>("readonly", (store) =>
        store.get(id),
      );
export const removeDesign = (id: string) =>
  !useMockApi
    ? request<void>("DELETE", "/designs/" + encodeURIComponent(id))
    : transaction("readwrite", (store) => store.delete(id));
export async function saveDesign(
  design: Design,
  note: string,
): Promise<Customization> {
  const id = crypto.randomUUID();
  const saved: SavedDesign = { cut: design.cut, note: note.trim(), faces: {} };
  const canvas = document.createElement("canvas");
  canvas.width = 1000;
  canvas.height = 900;
  const ctx = canvas.getContext("2d")!;
  for (const side of sides) {
    const face = design.faces[side];
    if (!face) continue;
    drawFace(ctx, design.cut, face, null);
    const { file, x, y, zoom, fit } = face;
    saved.faces[side] = {
      file,
      x,
      y,
      zoom,
      fit,
      preview: canvas.toDataURL("image/webp", 0.92),
    };
  }
  const selected = Object.keys(saved.faces);
  if (!selected.length) throw new Error("Visuel manquant");
  if (!useMockApi) return uploadDesign(saved);
  await transaction("readwrite", (store) => store.add(saved, id));
  return { id, shape: design.cut.shape, sides: selected };
}
export async function verifyDesign(custom: Customization) {
  const design = await readDesign(custom.id);
  if (
    !design ||
    !custom.sides.length ||
    custom.sides.some((s) => !design.faces[s as Side]?.file)
  )
    throw new Error(
      "Visuel indisponible. Retirez cet article et personnalisez-le à nouveau.",
    );
}

async function uploadDesign(design: SavedDesign) {
  const form = new FormData();
  const faces: Record<string, unknown> = {};
  for (const side of sides) {
    const face = design.faces[side];
    if (!face) continue;
    const { file, preview, ...frame } = face;
    faces[side] = { ...frame, name: file.name };
    form.append(side, file);
    form.append(
      side + "Preview",
      new Blob(
        [Uint8Array.from(atob(preview.split(",")[1]), (c) => c.charCodeAt(0))],
        { type: "image/webp" },
      ),
      "preview.webp",
    );
  }
  form.append(
    "meta",
    JSON.stringify({ cut: design.cut, note: design.note, faces }),
  );
  const response = await fetch(baseUrl + "/designs", {
    method: "POST",
    headers: { "X-NAFAS": "store" },
    credentials: "include",
    body: form,
  });
  const result = await response.json();
  if (!response.ok) throw Error(result.error || "Envoi impossible.");
  return result.data as Customization;
}
async function remoteDesign(id: string): Promise<SavedDesign> {
  const path = "/designs/" + encodeURIComponent(id);
  const data = await request<{
    cut: Cut;
    note: string;
    faces: Partial<
      Record<
        Side,
        Omit<Face, "image" | "file"> & { name: string; mime: string }
      >
    >;
  }>("GET", path);
  const saved: SavedDesign = { cut: data.cut, note: data.note, faces: {} };
  await Promise.all(
    sides.map(async (side) => {
      const face = data.faces[side];
      if (!face) return;
      const url = baseUrl + path + "/" + side;
      const response = await fetch(url, { credentials: "include" });
      if (!response.ok) throw Error("Visuel indisponible.");
      saved.faces[side] = {
        ...face,
        file: new File([await response.blob()], face.name, { type: face.mime }),
        preview: url + "Preview",
      };
    }),
  );
  return saved;
}
