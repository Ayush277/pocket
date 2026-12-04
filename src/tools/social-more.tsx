"use client";

import { Stats } from "@/components/tool/Stats";
import type { Values } from "@/components/tool/Runner";
import { encode, loadImage, makeCanvas } from "@/lib/canvas";
import { baseName } from "@/lib/files";
import { define } from "./define";
import { postSizes } from "./social-sizes";

/** Wraps text to a width on a canvas, keeping typed line breaks. */
export function wrapText(ctx: CanvasRenderingContext2D, text: string, width: number) {
  return text.split("\n").flatMap((paragraph) => {
    const out = [""];
    for (const word of paragraph.split(" ")) {
      const next = out.at(-1) ? `${out.at(-1)} ${word}` : word;
      if (ctx.measureText(next).width <= width || !out.at(-1)) out[out.length - 1] = next;
      else out.push(word);
    }
    return out;
  });
}

// A blank line made of an invisible separator survives apps that collapse empty lines.
const keepBreaks = (text: string) => text.replace(/\r/g, "").split("\n").map((l) => l.trimEnd() || "⁣").join("\n");
const font = (v: Values) => ({ sans: "system-ui, sans-serif", serif: "Georgia, serif", mono: "ui-monospace, monospace" })[String(v.font) as "sans"];

export default Object.fromEntries([
  define({
    slug: "post-image-maker",
    fields: [
      { key: "text", label: "Text", type: "textarea", value: "Ship small.\nShip often." },
      { key: "by", label: "Signature", type: "text", value: "" },
      { key: "size", label: "Size", type: "select", value: "1080x1080", options: postSizes },
      { key: "font", label: "Font", type: "select", value: "sans", options: [["sans", "Sans"], ["serif", "Serif"], ["mono", "Mono"]] },
      { key: "from", label: "Background from", type: "color", value: "#111111" },
      { key: "to", label: "Background to", type: "color", value: "#3b2430" },
      { key: "color", label: "Text colour", type: "color", value: "#fafafa" },
      { key: "align", label: "Align", type: "select", value: "center", options: [["center", "Centre"], ["left", "Left"]] },
    ],
    action: "Make image",
    async run({ values }) {
      const [w, h] = String(values.size).split("x").map(Number);
      const { canvas, ctx } = makeCanvas(w, h);
      const fill = ctx.createLinearGradient(0, 0, w, h);
      fill.addColorStop(0, String(values.from));
      fill.addColorStop(1, String(values.to));
      ctx.fillStyle = fill;
      ctx.fillRect(0, 0, w, h);
      const pad = Math.min(w, h) * 0.1;
      let size = Math.min(w, h) * 0.11;
      let rows: string[] = [];
      for (; size > 10; size *= 0.92) {
        ctx.font = `700 ${size}px ${font(values)}`;
        rows = wrapText(ctx, String(values.text), w - pad * 2);
        if (rows.length * size * 1.25 <= h - pad * 3 && rows.every((r) => ctx.measureText(r).width <= w - pad * 2)) break;
      }
      ctx.fillStyle = String(values.color);
      ctx.textBaseline = "middle";
      ctx.textAlign = values.align === "left" ? "left" : "center";
      const x = values.align === "left" ? pad : w / 2;
      rows.forEach((r, i) => ctx.fillText(r, x, h / 2 + (i - (rows.length - 1) / 2) * size * 1.25));
      if (values.by) {
        ctx.font = `400 ${Math.min(w, h) * 0.032}px ${font(values)}`;
        ctx.fillText(String(values.by), x, h - pad);
      }
      return { files: [{ name: `post-${values.size}.png`, blob: await encode(canvas, "image/png") }] };
    },
  }),
  define({
    slug: "caption-formatter",
    input: { label: "Caption", sample: "New release   today  \n\n\nTry it now #privacy #tools and tell me what you think #buildinpublic" },
    live: true,
    fields: [
      { key: "spaces", label: "Tidy spacing", type: "checkbox", value: true },
      { key: "tags", label: "Move hashtags to the end", type: "checkbox", value: true },
      { key: "breaks", label: "Keep blank lines on apps that remove them", type: "checkbox", value: true },
    ],
    run({ text, values }) {
      let out = text;
      const tags: string[] = [];
      if (values.tags) out = out.replace(/(^|\s)(#[\p{L}\p{N}_]+)/gu, (_, space, tag) => (tags.push(tag), space));
      if (values.spaces) out = out.replace(/[ \t]+/g, " ").replace(/ *\n */g, "\n").replace(/\n{3,}/g, "\n\n").trim();
      if (tags.length) out = `${out.trim()}\n\n${[...new Set(tags)].join(" ")}`;
      const length = [...out].length;
      if (values.breaks) out = keepBreaks(out);
      return { text: out, textName: "caption.txt", note: `${length} characters · ${tags.length} hashtags` };
    },
  }),
  define({
    slug: "line-break-formatter",
    input: { label: "Text with line breaks", sample: "First line\n\nSecond line after a gap\n\n\nThird line" },
    live: true,
    fields: [{ key: "mode", label: "Do", type: "select", value: "keep", options: [["keep", "Protect blank lines"], ["space", "Double space every line"], ["join", "Join wrapped lines into paragraphs"], ["sentence", "One sentence per line"]] }],
    run({ text, values }) {
      const out = values.mode === "keep" ? keepBreaks(text) : values.mode === "space" ? keepBreaks(text.split("\n").filter((l) => l.trim()).join("\n\n")) : values.mode === "join" ? text.split(/\n\s*\n/).map((p) => p.replace(/\s*\n\s*/g, " ").trim()).join("\n\n") : text.replace(/\s*\n\s*/g, " ").replace(/([.!?])\s+/g, "$1\n");
      return { text: out };
    },
  }),
  define({
    slug: "profile-picture-maker",
    files: { kinds: ["image"], title: "Drop a photo" },
    fields: [
      { key: "zoom", label: "Zoom %", type: "range", value: 100, min: 100, max: 300 },
      { key: "x", label: "Move left or right", type: "range", value: 0, min: -100, max: 100 },
      { key: "y", label: "Move up or down", type: "range", value: 0, min: -100, max: 100 },
      { key: "shape", label: "Shape", type: "select", value: "circle", options: [["circle", "Circle"], ["rounded", "Rounded square"], ["square", "Square"]] },
      { key: "ring", label: "Ring width", type: "range", value: 28, min: 0, max: 80 },
      { key: "from", label: "Ring colour", type: "color", value: "#e5533d" },
      { key: "to", label: "Second ring colour", type: "color", value: "#7c5cff" },
      { key: "size", label: "Pixels", type: "select", value: "1024", options: [["400", "400"], ["512", "512"], ["1024", "1024"]] },
    ],
    action: "Make picture",
    async run({ files: [file], values }) {
      const size = Number(values.size);
      const ring = (Number(values.ring) * size) / 1024;
      const img = await loadImage(file);
      const { canvas, ctx } = makeCanvas(size, size);
      const path = (inset: number) => {
        ctx.beginPath();
        if (values.shape === "circle") ctx.arc(size / 2, size / 2, size / 2 - inset, 0, Math.PI * 2);
        else ctx.roundRect(inset, inset, size - inset * 2, size - inset * 2, values.shape === "rounded" ? size * 0.22 - inset : 0);
      };
      if (ring) {
        const fill = ctx.createLinearGradient(0, 0, size, size);
        fill.addColorStop(0, String(values.from));
        fill.addColorStop(1, String(values.to));
        ctx.fillStyle = fill;
        path(0);
        ctx.fill();
      }
      const inset = ring ? ring * 1.6 : 0;
      ctx.save();
      path(inset);
      ctx.clip();
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, size, size);
      const scale = Math.max(size / img.width, size / img.height) * (Number(values.zoom) / 100);
      const w = img.width * scale;
      const h = img.height * scale;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, ((size - w) / 2) * (1 - Number(values.x) / 100), ((size - h) / 2) * (1 - Number(values.y) / 100), w, h);
      ctx.restore();
      return { files: [{ name: `${baseName(file.name)}-profile.png`, blob: await encode(canvas, "image/png") }] };
    },
  }),
  define({
    slug: "social-size-guide",
    live: true,
    fields: [{ key: "query", label: "Filter by platform", type: "text", value: "" }],
    note: "Common sizes at the time of writing. Platforms change them.",
    run: ({ values }) => ({ node: <Stats data={Object.fromEntries(postSizes.filter(([, name]) => name.toLowerCase().includes(String(values.query).toLowerCase())).map(([size, name]) => [name, size.replace("x", " × ")]))} /> }),
  }),
]);
