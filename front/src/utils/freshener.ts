export const shapes = ["Ronde", "Rectangulaire"] as const;
export type Shape = (typeof shapes)[number];
export type Cut = { shape: Shape; ratio: number; radius: number };
export type Face = {
  image: HTMLImageElement;
  file: File;
  fit: boolean;
  zoom: number;
  x: number;
  y: number;
};
export const centered = { fit: false, zoom: 1, x: 0, y: 0 };
export const clamp = (n: number) => Math.max(-1, Math.min(1, n));
export async function loadArtwork(file: File) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type))
    throw new Error("Choisissez une image JPG, PNG ou WebP.");
  if (file.size > 10 * 1024 * 1024)
    throw new Error("Choisissez une image de 10 Mo maximum.");
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    if (image.naturalHeight * image.naturalWidth > 32000000)
      throw new Error("Choisissez une image de 32 mégapixels maximum.");
    return image;
  } finally {
    URL.revokeObjectURL(url);
  }
}
function size(cut: Cut) {
  const ratio = cut.shape === "Rectangulaire" ? 0.66 : 1;
  const height = Math.min(610, 640 / ratio);
  return { width: height * ratio, height };
}
export function placement(face: Face, cut: Cut) {
  const { width, height } = size(cut);
  const safeArea = 0.66;
  const scale = face.fit
    ? Math.min(
        width / face.image.naturalWidth,
        height / face.image.naturalHeight,
      ) *
      safeArea *
      face.zoom
    : Math.max(
        width / face.image.naturalWidth,
        height / face.image.naturalHeight,
      ) * face.zoom;
  const w = face.image.naturalWidth * scale,
    h = face.image.naturalHeight * scale;
  return {
    w,
    h,
    dx: Math.abs(w - width) / 2,
    dy: Math.abs(h - height) / 2,
  };
}
// Each side is drawn in the same 1000 × 900 coordinate space.
export function drawFace(
  ctx: CanvasRenderingContext2D,
  cut: Cut,
  face: Face | undefined,
  logo: HTMLImageElement | null,
) {
  const { width: w, height: h } = size(cut);
  const top = 486 - h / 2;
  ctx.save();
  ctx.fillStyle = "#eae6de";
  ctx.fillRect(0, 0, 1000, 900);
  ctx.translate(500, top);
  const path = new Path2D();
  path.roundRect(-w / 2, 0, w, h, cut.shape === "Ronde" ? h / 2 : 30);
  const hole = Math.max(34, h * 0.073);
  ctx.save();
  ctx.shadowColor = "#271b0d40";
  ctx.shadowBlur = 34;
  ctx.shadowOffsetY = 22;
  ctx.shadowOffsetX = 10;
  ctx.fillStyle = "#121210";
  ctx.fill(path);
  ctx.restore();
  ctx.save();
  ctx.clip(path);
  if (face) {
    const { w: iw, h: ih, dx, dy } = placement(face, cut);
    ctx.fillStyle = "#fff";
    ctx.fillRect(-w / 2, 0, w, h);
    ctx.drawImage(
      face.image,
      -iw / 2 + dx * face.x,
      (h - ih) / 2 + dy * face.y,
      iw,
      ih,
    );
  } else if (logo) {
    const width = w * 0.65;
    const height = (width * logo.naturalHeight) / logo.naturalWidth;
    ctx.drawImage(logo, -width / 2, (h - height) / 2, width, height);
  }
  ctx.restore();
  ctx.lineJoin = "round";
  ctx.lineWidth = 4;
  ctx.strokeStyle = "#bb9747";
  ctx.stroke(path);
  ctx.beginPath();
  ctx.arc(0, hole, 16, 0, Math.PI * 2);
  ctx.fillStyle = "#2b2214";
  ctx.fill();
  ctx.stroke();
  for (const sign of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(sign * 48, -top);
    ctx.lineTo(sign * 4, hole);
    ctx.lineWidth = 10;
    ctx.strokeStyle = "#503b1e";
    ctx.stroke();
    ctx.lineWidth = 6;
    ctx.strokeStyle = "#c8a45c";
    ctx.setLineDash([6, 3]);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();
}
