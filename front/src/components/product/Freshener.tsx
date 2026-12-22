import { useEffect, useState, useRef } from "react";
import { Upload, Download, Trash2, RotateCcw, Check } from "lucide-react";
import { Select } from "../ui";
import { settings } from "../../config/store";
import {
  drawFace,
  placement,
  clamp,
  loadArtwork,
  centered,
  shapes,
  type Cut,
  type Face,
  type Shape,
} from "../../utils/freshener";
import { sides, type Side, type Design } from "../../services/artwork";
export function Freshener({
  design,
  change,
  setBusy,
  busy,
}: {
  design: Design;
  busy: boolean;
  setBusy: (value: boolean) => void;
  change: (value: Design) => void;
}) {
  const { cut, faces } = design;
  const [side, setSide] = useState<Side>("Recto");
  const [logo, setLogo] = useState<HTMLImageElement | null>(null);
  const [error, setError] = useState("");

  const canvas = useRef<HTMLCanvasElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const drag = useRef<{ x: number; y: number; face: Face } | null>(null);
  const face = faces[side];
  useEffect(() => {
    const img = new Image();
    img.onload = () => setLogo(img);
    img.src = settings.logo;
    return () => {
      img.onload = null;
    };
  }, []);
  useEffect(() => {
    const context = canvas.current?.getContext("2d");
    if (context) drawFace(context, cut, face, logo);
  }, [cut, face, logo]);
  const update = (value?: Face) =>
    change({ cut, faces: { ...faces, [side]: value } });
  const changeCut = (value: Partial<Cut>) =>
    change({ faces, cut: { ...cut, ...value } });
  async function upload(file: File) {
    setBusy(true);
    setError("");
    try {
      const image = await loadArtwork(file);
      update({ image, file, ...centered });
    } catch (e) {
      setError(
        e instanceof Error && !(e instanceof DOMException)
          ? e.message
          : "Image illisible. Essayez un autre fichier.",
      );
    } finally {
      setBusy(false);
    }
  }
  function save() {
    const selected = sides.filter((s) => faces[s]);
    const sheet = document.createElement("canvas");
    sheet.width = 1000 * selected.length;
    sheet.height = 1000;
    const context = sheet.getContext("2d")!;
    selected.forEach((s, i) => {
      context.save();
      context.translate(1000 * i, 0);
      drawFace(context, cut, faces[s], null);
      context.fillStyle = "#f7f6f2";
      context.fillRect(0, 900, 1000, 100);
      context.fillStyle = "#242424";
      context.font = "30px sans-serif";
      context.textAlign = "center";
      context.fillText("NAFAS  ·  " + s + "  ·  " + cut.shape, 500, 960);
      context.restore();
    });
    const a = document.createElement("a");
    a.download = "NAFAS-" + selected.join("-") + ".png";
    a.href = sheet.toDataURL("image/png");
    a.click();
  }
  return (
    <div className="designer">
      <div className="sides" role="group" aria-label="Face à personnaliser">
        {sides.map((s) => (
          <button
            key={s}
            type="button"
            disabled={busy}
            aria-pressed={side === s}
            onClick={() => {
              setSide(s);
              setError("");
            }}
          >
            {s}
            {faces[s] && <Check size={15} aria-label="Image ajoutée" />}
          </button>
        ))}
      </div>
      <canvas
        ref={canvas}
        width="1000"
        height="900"
        aria-label={"Aperçu " + side + " · " + cut.shape}
        tabIndex={face ? 0 : undefined}
        className={face ? "movable" : ""}
        onPointerDown={(e) => {
          if (!face || !e.isPrimary) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { x: e.clientX, y: e.clientY, face };
        }}
        onPointerMove={(e) => {
          const start = drag.current;
          if (!start || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
          const { dx, dy } = placement(start.face, cut);
          const scale = 1000 / e.currentTarget.clientWidth;
          update({
            ...start.face,
            x: dx
              ? clamp(start.face.x + ((e.clientX - start.x) * scale) / dx)
              : 0,
            y: dy
              ? clamp(start.face.y + ((e.clientY - start.y) * scale) / dy)
              : 0,
          });
        }}
        onLostPointerCapture={() => {
          drag.current = null;
        }}
        onKeyDown={(e) => {
          if (
            !face ||
            !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)
          )
            return;
          e.preventDefault();
          update({
            ...face,
            x: clamp(
              face.x +
                (e.key === "ArrowLeft"
                  ? -0.1
                  : e.key === "ArrowRight"
                    ? 0.1
                    : 0),
            ),
            y: clamp(
              face.y +
                (e.key === "ArrowUp" ? -0.1 : e.key === "ArrowDown" ? 0.1 : 0),
            ),
          });
        }}
      />
      <input
        hidden
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        aria-label={"Fichier " + side}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void upload(file);
        }}
      />
      <div className="art-actions">
        <button
          type="button"
          className="button"
          disabled={busy}
          onClick={() => input.current?.click()}
        >
          <Upload size={17} />
          {busy
            ? "Chargement…"
            : (face ? "Remplacer" : "Importer") + " le " + side.toLowerCase()}
        </button>
        {face && (
          <button
            type="button"
            aria-label={"Supprimer le " + side.toLowerCase()}
            disabled={busy}
            onClick={() => {
              update();
              setError("");
            }}
          >
            <Trash2 size={18} />
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className="issue">
          {error}
        </p>
      )}
      {face ? (
        <>
          <label className="fit-art">
            <input
              type="checkbox"
              checked={face.fit}
              onChange={(e) =>
                update({ ...face, ...centered, fit: e.target.checked })
              }
            />
            Afficher l’image entière sur fond blanc
          </label>
          <div className="zoom-row">
            <label>
              Zoom
              <input
                type="range"
                min={1}
                max={4}
                step={0.01}
                value={face.zoom}
                onChange={(e) =>
                  update({ ...face, zoom: Number(e.target.value) })
                }
              />
            </label>
            <button
              type="button"
              aria-label="Recentrer et réinitialiser"
              onClick={() => update({ ...face, ...centered })}
            >
              <RotateCcw size={17} />
            </button>
          </div>
          <p>Déplacez la photo au doigt, à la souris ou avec les flèches.</p>
        </>
      ) : (
        <p>
          JPG, PNG ou WebP · 10 Mo maximum par face. Une même forme pour les
          deux faces.
        </p>
      )}
      <label>
        Forme souhaitée
        <Select
          className="field"
          disabled={busy}
          value={cut.shape}
          onChange={(e) => changeCut({ shape: e.target.value as Shape })}
        >
          {shapes.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </Select>
      </label>
      {(faces.Recto || faces.Verso) && (
        <button type="button" className="source-link" onClick={save}>
          <Download size={16} />
          Télécharger l’aperçu PNG
        </button>
      )}
    </div>
  );
}
