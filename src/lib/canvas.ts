export function makeCanvas(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser could not create a drawing surface.");
  return { canvas, ctx };
}

export function encode(canvas: HTMLCanvasElement, type: string, quality?: number) {
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) => {
        if (!blob) return reject(new Error("The image is too large for this browser to save."));
        if (blob.type !== type) return reject(new Error(`This browser cannot save ${type.split("/")[1].toUpperCase()} files.`));
        resolve(blob);
      },
      type,
      quality,
    ),
  );
}

/** Decodes a picture, applying its camera orientation. */
export async function loadImage(file: Blob): Promise<ImageBitmap | HTMLImageElement> {
  try {
    return await createImageBitmap(file);
  } catch {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      if (!img.width) throw new Error();
      return img;
    } catch {
      throw new Error("This image format could not be decoded by your browser.");
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}

export const dataUrlBytes = async (url: string) => new Uint8Array(await (await fetch(url)).arrayBuffer());

/** Text as a transparent PNG, so any language the browser can show also works in a PDF. */
export function textImage(text: string, fontPx: number, color: string, family = "sans-serif") {
  const lines = text.split("\n");
  const font = `${fontPx}px ${family}`;
  const measure = makeCanvas(1, 1).ctx;
  measure.font = font;
  const width = Math.max(...lines.map((l) => measure.measureText(l).width)) + fontPx * 0.4;
  const { canvas, ctx } = makeCanvas(width, lines.length * fontPx * 1.3);
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textBaseline = "middle";
  lines.forEach((l, i) => ctx.fillText(l, fontPx * 0.2, fontPx * 1.3 * (i + 0.5)));
  return canvas;
}
