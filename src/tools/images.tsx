"use client";

import { formatBytes, type Output } from "@/lib/files";
import { define } from "./define";
import { Cropper } from "./image-cropper";
import { PhotoEditor } from "./image-editor";
import { formats, keepType, redraw } from "./image-shared";
import type { Spec } from "@/components/tool/Runner";

const many = { kinds: ["image"], multiple: true, title: "Drop images" };

async function each(files: File[], progress: (m: string) => void, work: (f: File) => Promise<Output>) {
  const out: Output[] = [];
  for (const [i, f] of files.entries()) {
    progress(`Image ${i + 1} of ${files.length}`);
    out.push(await work(f));
  }
  return out;
}

const quality = { key: "quality", label: "Quality", type: "range", value: 75, min: 10, max: 100, step: 5 } as const;

const specs: Spec[] = [
  {
    slug: "image-compressor",
    files: many,
    action: "Compress",
    fields: [
      { key: "type", label: "Save as", type: "select", value: "image/webp", options: [["image/webp", "WebP"], ["image/jpeg", "JPEG"]] },
      { ...quality },
      { key: "max", label: "Longest side in pixels (0 keeps size)", type: "number", value: 0, min: 0 },
    ],
    async run({ files, values, progress }) {
      const max = Number(values.max) || 0;
      const out = await each(files, progress, (f) =>
        redraw(f, String(values.type), Number(values.quality) / 100, (w, h) => {
          const s = max ? Math.min(1, max / Math.max(w, h)) : 1;
          return [w * s, h * s];
        }),
      );
      const before = files.reduce((n, f) => n + f.size, 0);
      const after = out.reduce((n, f) => n + f.blob.size, 0);
      return { files: out, note: `${formatBytes(before)} → ${formatBytes(after)}${after >= before ? " (not smaller; try a lower quality)" : ""}` };
    },
  },
  {
    slug: "image-converter",
    files: many,
    action: "Convert",
    note: "Which formats can be saved depends on your browser. See the privacy page.",
    fields: [{ key: "type", label: "Convert to", type: "select", value: "image/png", options: formats }, { ...quality, value: 90 }],
    run: async ({ files, values, progress }) => ({ files: await each(files, progress, (f) => redraw(f, String(values.type), Number(values.quality) / 100)) }),
  },
  {
    slug: "image-resizer",
    files: many,
    action: "Resize",
    fields: [
      { key: "mode", label: "Resize by", type: "select", value: "percent", options: [["percent", "Percentage"], ["width", "Width"], ["height", "Height"], ["exact", "Exact size"]] },
      { key: "percent", label: "Percentage", type: "number", value: 50, min: 1, max: 800 },
      { key: "width", label: "Width (px)", type: "number", value: 1200, min: 1 },
      { key: "height", label: "Height (px)", type: "number", value: 800, min: 1 },
    ],
    run: async ({ files, values, progress }) => ({
      files: await each(files, progress, (f) =>
        redraw(f, keepType(f), 0.92, (w, h) => {
          const p = Number(values.percent) / 100;
          const tw = Number(values.width);
          const th = Number(values.height);
          const size: [number, number] = values.mode === "width" ? [tw, (h * tw) / w] : values.mode === "height" ? [(w * th) / h, th] : values.mode === "exact" ? [tw, th] : [w * p, h * p];
          if (!(size[0] >= 1 && size[1] >= 1)) throw new Error("Enter a size of at least 1 pixel.");
          return size;
        }),
      ),
    }),
  },
  {
    slug: "remove-metadata",
    files: many,
    action: "Remove metadata",
    note: "Pictures are saved again from their pixels, so EXIF, GPS and camera details are left behind. Animation is not kept.",
    run: async ({ files, progress }) => ({ files: await each(files, progress, (f) => redraw(f, keepType(f), 0.95)) }),
  },
];

export default Object.fromEntries([...specs.map(define), ["image-cropper", Cropper], ["photo-editor", PhotoEditor]]);
