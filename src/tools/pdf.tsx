"use client";

import { degrees, PDFDocument, rgb, StandardFonts } from "@cantoo/pdf-lib";
import { dataUrlBytes, encode, loadImage, makeCanvas, textImage } from "@/lib/canvas";
import { baseName, plural } from "@/lib/files";
import { copyOf, loadPdf, openForReading, parseRanges, pdfBlob, pickPages, renderPage } from "@/lib/pdf";
import type { Option } from "@/components/tool/Runner";
import { define } from "./define";
import { Metadata } from "./pdf-metadata";
import { Reorder } from "./pdf-reorder";
import { Workspace } from "./pdf-workspace";
import { rasterize } from "./pdf-raster";

const one = (title = "Drop a PDF") => ({ kinds: ["pdf"], title });
const pagesField = (value: string, label = "Pages (for example 1-3, 5)"): Option => ({ key: "pages", label, type: "text", value });
const out = async (file: File, doc: PDFDocument, suffix: string, note?: string) => ({
  files: [{ name: `${baseName(file.name)}-${suffix}.pdf`, blob: await pdfBlob(doc) }],
  note,
});

const tools = [
  define({
    slug: "merge-pdf",
    files: { kinds: ["pdf"], multiple: true, min: 2, title: "Drop two or more PDFs" },
    action: "Merge",
    note: "Bookmarks, form behaviour and digital signatures may not survive merging.",
    async run({ files, progress }) {
      const doc = await PDFDocument.create();
      for (const [i, file] of files.entries()) {
        progress(`Reading ${i + 1} of ${files.length}`);
        const source = await loadPdf(file);
        (await doc.copyPages(source, source.getPageIndices())).forEach((p) => doc.addPage(p));
      }
      return { files: [{ name: "merged.pdf", blob: await pdfBlob(doc) }], note: plural(doc.getPageCount(), "page") };
    },
  }),
  define({
    slug: "split-pdf",
    files: one(),
    action: "Split",
    fields: [
      { key: "mode", label: "Split by", type: "select", value: "each", options: [["each", "Every page"], ["every", "Every N pages"], ["ranges", "Ranges, one file each"]] },
      { key: "n", label: "N (for every N pages)", type: "number", value: 2, min: 1 },
      pagesField("1", "Ranges (for example 1-3, 4-)"),
    ],
    async run({ files: [file], values, progress }) {
      const source = await loadPdf(file);
      const count = source.getPageCount();
      const size = values.mode === "every" ? Math.max(1, Math.floor(Number(values.n) || 1)) : 1;
      const groups =
        values.mode === "ranges"
          ? parseRanges(String(values.pages), count)
          : Array.from({ length: Math.ceil(count / size) }, (_, i) => source.getPageIndices().slice(i * size, (i + 1) * size));
      const files = [];
      for (const [i, group] of groups.entries()) {
        progress(`File ${i + 1} of ${groups.length}`);
        files.push({ name: `${baseName(file.name)}-part-${i + 1}.pdf`, blob: await pdfBlob(await copyOf(source, group)) });
      }
      return { files, note: plural(files.length, "file") };
    },
  }),
  define({
    slug: "compress-pdf",
    files: one(),
    action: "Compress",
    fields: [
      { key: "mode", label: "Method", type: "select", value: "safe", options: [["safe", "Lossless (keeps text)"], ["strong", "Strong (pages become images)"]] },
      { key: "dpi", label: "Strong: resolution (DPI)", type: "range", value: 110, min: 50, max: 200, step: 10 },
      { key: "quality", label: "Strong: JPEG quality", type: "range", value: 65, min: 20, max: 95, step: 5 },
    ],
    note: "Strong mode removes selectable text and links. Some files cannot be made smaller.",
    async run({ files: [file], values, progress }) {
      const doc = values.mode === "strong" ? await rasterize(file, Number(values.dpi), Number(values.quality) / 100, progress) : await loadPdf(file);
      const result = await out(file, doc, "compressed");
      const size = result.files[0].blob.size;
      const change = Math.round((1 - size / file.size) * 100);
      return { ...result, note: change > 0 ? `${change}% smaller` : "No saving: the result is not smaller, so keep your original." };
    },
  }),
  define({
    slug: "images-to-pdf",
    files: { kinds: ["image"], multiple: true, title: "Drop images" },
    action: "Create PDF",
    fields: [
      { key: "size", label: "Page size", type: "select", value: "fit", options: [["fit", "Fit each image"], ["a4", "A4"], ["letter", "Letter"]] },
      { key: "margin", label: "Margin (points)", type: "number", value: 0, min: 0, max: 200 },
    ],
    async run({ files, values, progress }) {
      const doc = await PDFDocument.create();
      const margin = Math.max(0, Number(values.margin) || 0);
      for (const [i, file] of files.entries()) {
        progress(`Image ${i + 1} of ${files.length}`);
        const img = await loadImage(file);
        const { canvas, ctx } = makeCanvas(img.width, img.height);
        const jpeg = file.type === "image/jpeg";
        ctx.drawImage(img, 0, 0);
        const bytes = new Uint8Array(await (await encode(canvas, jpeg ? "image/jpeg" : "image/png", 0.92)).arrayBuffer());
        const embedded = jpeg ? await doc.embedJpg(bytes) : await doc.embedPng(bytes);
        let [w, h]: number[] = values.size === "a4" ? [595.28, 841.89] : values.size === "letter" ? [612, 792] : [img.width * 0.75 + margin * 2, img.height * 0.75 + margin * 2];
        if (values.size !== "fit" && img.width > img.height) [w, h] = [h, w];
        if (margin * 2 >= Math.min(w, h)) throw new Error("The margin is larger than the page.");
        const scale = Math.min((w - margin * 2) / img.width, (h - margin * 2) / img.height);
        doc.addPage([w, h]).drawImage(embedded, { x: (w - img.width * scale) / 2, y: (h - img.height * scale) / 2, width: img.width * scale, height: img.height * scale });
      }
      return { files: [{ name: "images.pdf", blob: await pdfBlob(doc) }] };
    },
  }),
  define({
    slug: "pdf-to-images",
    files: one(),
    action: "Convert",
    fields: [
      { key: "type", label: "Format", type: "select", value: "image/png", options: [["image/png", "PNG"], ["image/jpeg", "JPG"], ["image/webp", "WebP"]] },
      { key: "dpi", label: "Resolution", type: "select", value: "150", options: [["72", "72 DPI"], ["150", "150 DPI"], ["300", "300 DPI"]] },
      pagesField("", "Pages (blank for all)"),
    ],
    async run({ files: [file], values, progress }) {
      const { doc, close } = await openForReading(file);
      try {
        const pages = String(values.pages).trim() ? pickPages(String(values.pages), doc.numPages) : Array.from({ length: doc.numPages }, (_, i) => i);
        const type = String(values.type);
        const files = [];
        for (const [n, i] of pages.entries()) {
          progress(`Page ${n + 1} of ${pages.length}`);
          const { canvas } = await renderPage(doc, i, Number(values.dpi) / 72);
          files.push({ name: `${baseName(file.name)}-page-${i + 1}.${type.split("/")[1].replace("jpeg", "jpg")}`, blob: await encode(canvas, type, 0.92) });
        }
        return { files };
      } finally {
        await close();
      }
    },
  }),
  define({
    slug: "extract-pages",
    files: one(),
    action: "Extract",
    fields: [pagesField("1")],
    async run({ files: [file], values }) {
      const source = await loadPdf(file);
      const pages = pickPages(String(values.pages), source.getPageCount());
      return out(file, await copyOf(source, pages), "extracted", plural(pages.length, "page"));
    },
  }),
  define({
    slug: "delete-pages",
    files: one(),
    action: "Delete pages",
    fields: [pagesField("1", "Pages to delete")],
    async run({ files: [file], values }) {
      const source = await loadPdf(file);
      const drop = new Set(pickPages(String(values.pages), source.getPageCount()));
      const keep = source.getPageIndices().filter((i) => !drop.has(i));
      if (!keep.length) throw new Error("That would delete every page.");
      return out(file, await copyOf(source, keep), "trimmed", `${plural(keep.length, "page")} left`);
    },
  }),
  define({
    slug: "rotate-pdf",
    files: one(),
    action: "Rotate",
    fields: [
      { key: "angle", label: "Turn", type: "select", value: "90", options: [["90", "90° clockwise"], ["180", "180°"], ["270", "90° anticlockwise"]] },
      pagesField("", "Pages (blank for all)"),
    ],
    async run({ files: [file], values }) {
      const doc = await loadPdf(file);
      const pages = String(values.pages).trim() ? pickPages(String(values.pages), doc.getPageCount()) : doc.getPageIndices();
      for (const i of pages) {
        const page = doc.getPage(i);
        page.setRotation(degrees((page.getRotation().angle + Number(values.angle)) % 360));
      }
      return out(file, doc, "rotated");
    },
  }),
  define({
    slug: "add-watermark",
    files: one(),
    action: "Add watermark",
    fields: [
      { key: "text", label: "Text", type: "text", value: "CONFIDENTIAL" },
      { key: "size", label: "Size", type: "range", value: 60, min: 12, max: 160 },
      { key: "opacity", label: "Opacity %", type: "range", value: 25, min: 5, max: 100 },
      { key: "angle", label: "Angle", type: "range", value: 45, min: -90, max: 90 },
      { key: "color", label: "Colour", type: "color", value: "#cc0000" },
    ],
    async run({ files: [file], values }) {
      const text = String(values.text).trim();
      if (!text) throw new Error("Enter the watermark text.");
      const doc = await loadPdf(file);
      const size = Number(values.size);
      const image = await doc.embedPng(await dataUrlBytes(textImage(text, size * 3, String(values.color), "sans-serif").toDataURL()));
      const w = image.width / 3;
      const h = image.height / 3;
      for (const page of doc.getPages()) {
        const box = page.getCropBox();
        const turn = ((Number(values.angle) + page.getRotation().angle) * Math.PI) / 180;
        page.drawImage(image, {
          x: box.x + box.width / 2 - (w / 2) * Math.cos(turn) + (h / 2) * Math.sin(turn),
          y: box.y + box.height / 2 - (w / 2) * Math.sin(turn) - (h / 2) * Math.cos(turn),
          width: w,
          height: h,
          rotate: degrees((turn * 180) / Math.PI),
          opacity: Number(values.opacity) / 100,
        });
      }
      return out(file, doc, "watermarked");
    },
  }),
  define({
    slug: "page-numbers",
    files: one(),
    action: "Add numbers",
    fields: [
      { key: "position", label: "Position", type: "select", value: "bc", options: [["bl", "Bottom left"], ["bc", "Bottom centre"], ["br", "Bottom right"], ["tl", "Top left"], ["tc", "Top centre"], ["tr", "Top right"]] },
      { key: "format", label: "Format", type: "select", value: "n", options: [["n", "1"], ["of", "1 / 10"], ["page", "Page 1"]] },
      { key: "start", label: "Start at", type: "number", value: 1, min: 0 },
      { key: "size", label: "Font size", type: "number", value: 11, min: 6, max: 48 },
    ],
    async run({ files: [file], values }) {
      const doc = await loadPdf(file);
      const font = await doc.embedFont(StandardFonts.Helvetica);
      const size = Number(values.size) || 11;
      const start = Number(values.start) || 0;
      const total = start + doc.getPageCount() - 1;
      const [vertical, horizontal] = String(values.position);
      doc.getPages().forEach((page, i) => {
        const n = start + i;
        const text = values.format === "of" ? `${n} / ${total}` : values.format === "page" ? `Page ${n}` : String(n);
        const box = page.getCropBox();
        const angle = ((page.getRotation().angle % 360) + 360) % 360;
        const sideways = angle % 180 !== 0;
        const width = sideways ? box.height : box.width;
        const height = sideways ? box.width : box.height;
        const tw = font.widthOfTextAtSize(text, size);
        // Position as the reader sees the page, then map back through its rotation.
        const vx = horizontal === "l" ? 28 : horizontal === "r" ? width - 28 - tw : (width - tw) / 2;
        const vy = vertical === "b" ? 24 : height - 24 - size;
        const [x, y] = angle === 90 ? [box.width - vy, vx] : angle === 180 ? [box.width - vx, box.height - vy] : angle === 270 ? [vy, box.height - vx] : [vx, vy];
        page.drawText(text, { x: box.x + x, y: box.y + y, size, font, color: rgb(0, 0, 0), rotate: degrees(angle) });
      });
      return out(file, doc, "numbered");
    },
  }),
  define({
    slug: "protect-pdf",
    files: one(),
    action: "Protect",
    fields: [
      { key: "password", label: "Password", type: "password", value: "" },
      { key: "again", label: "Repeat password", type: "password", value: "" },
      { key: "print", label: "Allow printing", type: "checkbox", value: true },
      { key: "copy", label: "Allow copying", type: "checkbox", value: false },
    ],
    note: "Keep the password safe: it cannot be recovered. Permission settings depend on the reader app honouring them.",
    async run({ files: [file], values }) {
      const password = String(values.password);
      if (password.length < 4) throw new Error("Use at least 4 characters.");
      if (password !== values.again) throw new Error("The passwords do not match.");
      const doc = await loadPdf(file);
      const owner = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
      doc.encrypt({ userPassword: password, ownerPassword: owner, permissions: { printing: values.print ? "highResolution" : undefined, copying: Boolean(values.copy) } });
      return out(file, doc, "protected");
    },
  }),
  define({
    slug: "unlock-pdf",
    files: one("Drop a protected PDF"),
    action: "Unlock",
    fields: [{ key: "password", label: "Password (leave blank if it only restricts editing)", type: "password", value: "" }],
    note: "Only unlock files you have the right to open. This does not guess passwords.",
    async run({ files: [file], values }) {
      const source = await loadPdf(file, String(values.password));
      return out(file, source, "unlocked");
    },
  }),
  define({
    slug: "pdf-to-text",
    files: one(),
    action: "Extract text",
    note: "Scanned pages are pictures and contain no text to extract.",
    async run({ files: [file], progress }) {
      const { doc, close } = await openForReading(file);
      try {
        const pages = [];
        for (let i = 1; i <= doc.numPages; i++) {
          progress(`Page ${i} of ${doc.numPages}`);
          const content = await (await doc.getPage(i)).getTextContent();
          pages.push(content.items.map((item) => ("str" in item ? item.str + (item.hasEOL ? "\n" : "") : "")).join(""));
        }
        const text = pages.join("\n\n").trim();
        if (!text) throw new Error("No text found. The pages are probably scans.");
        return { text, textName: `${baseName(file.name)}.txt` };
      } finally {
        await close();
      }
    },
  }),
];

export default Object.fromEntries([
  ...tools,
  ["pdf-metadata", Metadata],
  ["reorder-pages", Reorder],
  ["pdf-editor", () => <Workspace mode="edit" />],
  ["sign-pdf", () => <Workspace mode="sign" />],
  ["redact-pdf", () => <Workspace mode="redact" />],
]);
