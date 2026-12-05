"use client";

import { ask } from "@/lib/ai/client";
import { models, type ModelName } from "@/lib/ai/models";
import { encode, loadImage, makeCanvas } from "@/lib/canvas";
import { baseName, type Output } from "@/lib/files";
import { parseHex } from "@/lib/color";
import { define } from "./define";

async function pixels(file: File, maxPixels: number) {
  const img = await loadImage(file);
  const scale = Math.min(1, Math.sqrt(maxPixels / (img.width * img.height)));
  const { canvas, ctx } = makeCanvas(img.width * scale, img.height * scale);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return { canvas, ctx, data: ctx.getImageData(0, 0, canvas.width, canvas.height), shrunk: scale < 1 };
}

/** Clears pixels close to the corner colour: fast, and right for flat studio or paper backgrounds. */
function keyOut(data: ImageData, tolerance: number) {
  const { width: w, height: h, data: d } = data;
  const corners = [0, w - 1, (h - 1) * w, h * w - 1].map((i) => [d[i * 4], d[i * 4 + 1], d[i * 4 + 2]]);
  const seen = new Uint8Array(w * h);
  const stack: number[] = [];
  for (let x = 0; x < w; x++) stack.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y++) stack.push(y * w, y * w + w - 1);
  // Only areas connected to the edge are cleared, so similar colours inside the subject survive.
  while (stack.length) {
    const i = stack.pop()!;
    if (seen[i]) continue;
    seen[i] = 1;
    const distance = Math.min(...corners.map(([r, g, b]) => Math.hypot(d[i * 4] - r, d[i * 4 + 1] - g, d[i * 4 + 2] - b)));
    if (distance > tolerance) continue;
    d[i * 4 + 3] = distance > tolerance * 0.7 ? Math.round((255 * (distance - tolerance * 0.7)) / (tolerance * 0.3)) : 0;
    const x = i % w;
    if (x > 0) stack.push(i - 1);
    if (x < w - 1) stack.push(i + 1);
    if (i >= w) stack.push(i - w);
    if (i < w * (h - 1)) stack.push(i + w);
  }
  return data;
}

const specs = [
  define({
    slug: "background-remover",
    files: { kinds: ["image"], multiple: true, title: "Drop pictures" },
    action: "Remove background",
    fields: [
      { key: "method", label: "Method", type: "select", value: "modnet", options: [["modnet", `People, fast (AI, ${models.modnet.size})`], ["ormbg", `People, finer (AI, ${models.ormbg.size})`], ["colour", "Plain single colour background (no AI)"]] },
      { key: "tolerance", label: "Plain colour: tolerance", type: "range", value: 40, min: 5, max: 140 },
      { key: "fill", label: "New background", type: "select", value: "none", options: [["none", "Transparent"], ["color", "A colour"]] },
      { key: "color", label: "Colour", type: "color", value: "#ffffff" },
    ],
    note: "The AI models are trained to find people and run on this device. They are downloaded from Hugging Face on first use (Apache-2.0).",
    async run({ files, values, progress }) {
      const out: Output[] = [];
      for (const [n, file] of files.entries()) {
        const { canvas, ctx, data } = await pixels(file, 12_000_000);
        if (values.method === "colour") ctx.putImageData(keyOut(data, Number(values.tolerance)), 0, 0);
        else {
          const result = await ask({ task: "matte", model: values.method as ModelName, image: { data: data.data.slice(), width: data.width, height: data.height } }, (m) => progress(files.length > 1 ? `Image ${n + 1} of ${files.length}: ${m}` : m));
          const mask = makeCanvas(result.width, result.height);
          const alpha = mask.ctx.createImageData(result.width, result.height);
          result.mask.forEach((v, i) => (alpha.data[i * 4 + 3] = v));
          mask.ctx.putImageData(alpha, 0, 0);
          ctx.globalCompositeOperation = "destination-in";
          ctx.drawImage(mask.canvas, 0, 0, canvas.width, canvas.height);
          ctx.globalCompositeOperation = "source-over";
        }
        if (values.fill === "color" && parseHex(String(values.color))) {
          ctx.globalCompositeOperation = "destination-over";
          ctx.fillStyle = String(values.color);
          ctx.fillRect(0, 0, canvas.width, canvas.height);
        }
        out.push({ name: `${baseName(file.name)}-cutout.png`, blob: await encode(canvas, "image/png") });
      }
      return { files: out };
    },
  }),
  define({
    slug: "image-upscaler",
    files: { kinds: ["image"], title: "Drop a small picture" },
    action: "Enlarge 2×",
    note: `Uses the Swin2SR model (${models.upscale.size}, Apache-2.0) on this device, downloaded from Hugging Face on first use. Pictures above about 0.6 megapixels are reduced first, and each tile takes a few seconds.`,
    async run({ files: [file], progress }) {
      const { data, shrunk } = await pixels(file, 600_000);
      const result = await ask({ task: "upscale", model: "upscale", image: { data: data.data.slice(), width: data.width, height: data.height } }, progress);
      const { canvas, ctx } = makeCanvas(result.width, result.height);
      ctx.putImageData(new ImageData(result.data as Uint8ClampedArray<ArrayBuffer>, result.width, result.height), 0, 0);
      return { files: [{ name: `${baseName(file.name)}-2x.png`, blob: await encode(canvas, "image/png") }], note: `${data.width} × ${data.height} → ${result.width} × ${result.height}${shrunk ? " (input was reduced first)" : ""}` };
    },
  }),
  define({
    slug: "gif-frame-extractor",
    files: { kinds: ["image"], title: "Drop an animated GIF" },
    action: "Extract frames",
    async run({ files: [file], progress }) {
      if ((await file.slice(0, 4).text()) !== "GIF8") throw new Error("This is not a GIF. Choose a .gif file.");
      const { parseGIF, decompressFrames } = await import("gifuct-js");
      let frames;
      let gif;
      try {
        gif = parseGIF(await file.arrayBuffer());
        frames = decompressFrames(gif, true);
      } catch {
        throw new Error("This is not a readable GIF.");
      }
      if (!frames.length) throw new Error("No frames found.");
      if (frames.length > 500) throw new Error("GIFs up to 500 frames are supported.");
      const screen = makeCanvas(gif.lsd.width, gif.lsd.height);
      const files: Output[] = [];
      for (const [i, frame] of frames.entries()) {
        progress(`Frame ${i + 1} of ${frames.length}`);
        const { left, top, width, height } = frame.dims;
        const before = frame.disposalType === 3 ? screen.ctx.getImageData(0, 0, screen.canvas.width, screen.canvas.height) : undefined;
        const patch = makeCanvas(width, height);
        patch.ctx.putImageData(new ImageData(new Uint8ClampedArray(frame.patch), width, height), 0, 0);
        screen.ctx.drawImage(patch.canvas, left, top);
        files.push({ name: `${baseName(file.name)}-frame-${String(i + 1).padStart(3, "0")}.png`, blob: await encode(screen.canvas, "image/png") });
        if (frame.disposalType === 2) screen.ctx.clearRect(left, top, width, height);
        else if (before) screen.ctx.putImageData(before, 0, 0);
      }
      return { files, note: `${frames.length} frames` };
    },
  }),
];

export default Object.fromEntries(specs);
