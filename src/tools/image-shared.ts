import { encode, loadImage, makeCanvas } from "@/lib/canvas";
import { baseName } from "@/lib/files";

export const formats: [string, string][] = [["image/jpeg", "JPEG"], ["image/png", "PNG"], ["image/webp", "WebP"], ["image/avif", "AVIF"]];

export const keepType = (file: File) => (["image/jpeg", "image/png", "image/webp"].includes(file.type) ? file.type : "image/png");

export async function redraw(file: File, type: string, quality: number, size?: (w: number, h: number) => [number, number]) {
  const img = await loadImage(file);
  const [w, h] = size ? size(img.width, img.height) : [img.width, img.height];
  if (w * h > 50_000_000) throw new Error("That output is larger than 50 megapixels.");
  const { canvas, ctx } = makeCanvas(w, h);
  if (type === "image/jpeg") {
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const ext = type.split("/")[1].replace("jpeg", "jpg");
  return { name: `${baseName(file.name)}.${ext}`, blob: await encode(canvas, type, quality), width: canvas.width, height: canvas.height };
}
