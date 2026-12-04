"use client";

import { Stats } from "@/components/tool/Stats";
import { encode, loadImage, makeCanvas } from "@/lib/canvas";
import { baseName } from "@/lib/files";
import { define } from "./define";
import { postSizes } from "./social-sizes";

// Common limits at the time of writing; platforms change them.
const limits: [string, number][] = [["X post", 280], ["Instagram caption", 2200], ["LinkedIn post", 3000], ["TikTok caption", 2200], ["YouTube title", 100], ["Search title", 60], ["Search description", 160], ["SMS", 160]];

export default Object.fromEntries([
  define({
    slug: "social-image-resizer",
    files: { kinds: ["image"], title: "Drop a photo" },
    action: "Resize",
    fields: [
      { key: "size", label: "Size", type: "select", value: "1080x1080", options: postSizes },
      { key: "fit", label: "Fit", type: "select", value: "cover", options: [["cover", "Fill and crop"], ["contain", "Show whole image"]] },
      { key: "background", label: "Background", type: "color", value: "#ffffff" },
    ],
    async run({ files: [file], values }) {
      const [w, h] = String(values.size).split("x").map(Number);
      const img = await loadImage(file);
      const { canvas, ctx } = makeCanvas(w, h);
      ctx.fillStyle = String(values.background);
      ctx.fillRect(0, 0, w, h);
      const s = (values.fit === "cover" ? Math.max : Math.min)(w / img.width, h / img.height);
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, (w - img.width * s) / 2, (h - img.height * s) / 2, img.width * s, img.height * s);
      return { files: [{ name: `${baseName(file.name)}-${values.size}.jpg`, blob: await encode(canvas, "image/jpeg", 0.92) }] };
    },
  }),
  define({
    slug: "character-counter",
    files: { kinds: ["text"], title: "Open a text file, or type below" },
    input: { label: "Post text", sample: "Shipping something new today. Everything runs on your own device." },
    live: true,
    note: "Counts are characters. Some platforms count links and emoji differently.",
    run({ text }) {
      const n = [...text].length;
      return { node: <Stats data={Object.fromEntries(limits.map(([name, max]) => [name, n > max ? `${n - max} over` : `${max - n} left`]))} /> };
    },
  }),
]);
