"use client";

import { BlendMode, degrees, fill, PDFArray, PDFDict, PDFDocument, PDFHexString, PDFName, popGraphicsState, pushGraphicsState, rectangle, rgb, setFillingGrayscaleColor, setGraphicsState } from "@cantoo/pdf-lib";
import type { Option, Spec, Values } from "@/components/tool/Runner";
import { makeCanvas } from "@/lib/canvas";
import { baseName, plural } from "@/lib/files";
import { copyOf, loadPdf, openForReading, pdfBlob, pickPages, renderPage } from "@/lib/pdf";
import { drawFitted, embedUpright, paperOptions, papers, pdfColor, positions, stamper, viewRect, viewSize, type Paper } from "@/lib/pdf-layout";
import { define } from "./define";
import { rasterize } from "./pdf-raster";

type Ctx = Parameters<Spec["run"]>[0];
const num = (v: Values[string], fallback: number) => (v === "" || Number.isNaN(Number(v)) ? fallback : Number(v));
const result = async (file: File, doc: PDFDocument, suffix: string, note?: string) => ({
  files: [{ name: `${baseName(file.name)}-${suffix}.pdf`, blob: await pdfBlob(doc) }],
  note: note ?? plural(doc.getPageCount(), "page"),
});

/** A tool that takes one PDF and returns one PDF. */
const single = (slug: string, action: string, suffix: string, fields: Option[], work: (source: PDFDocument, ctx: Ctx, file: File) => Promise<PDFDocument>, note?: string) =>
  define({
    slug,
    action,
    fields,
    note,
    files: { kinds: ["pdf"], title: "Drop a PDF" },
    async run(ctx) {
      const file = ctx.files[0];
      return result(file, await work(await loadPdf(file), ctx, file), suffix);
    },
  });

const pages = (value = "", label = "Pages (blank for all)"): Option => ({ key: "pages", label, type: "text", value });
const chosen = (values: Values, doc: PDFDocument) => (String(values.pages ?? "").trim() ? pickPages(String(values.pages), doc.getPageCount()) : doc.getPageIndices());
const paper: Option = { key: "paper", label: "Paper", type: "select", value: "a4", options: paperOptions };
const position = (value: string): Option => ({ key: "position", label: "Position", type: "select", value, options: positions });
const fontSize: Option = { key: "size", label: "Font size", type: "number", value: 11, min: 6, max: 48 };
const lost = "Links and form fields are not carried over to the new pages.";

async function sheets(source: PDFDocument, order: (number | null)[], columns: number, rows: number, sheet: [number, number], gap: number, border: boolean) {
  const doc = await PDFDocument.create();
  const items = await embedUpright(doc, source.getPages());
  const per = columns * rows;
  const w = (sheet[0] - gap * (columns + 1)) / columns;
  const h = (sheet[1] - gap * (rows + 1)) / rows;
  if (w <= 0 || h <= 0) throw new Error("The gap is too large for this sheet.");
  for (let start = 0; start < order.length; start += per) {
    const page = doc.addPage(sheet);
    order.slice(start, start + per).forEach((index, n) => {
      if (index === null) return;
      const x = gap + (n % columns) * (w + gap);
      const y = sheet[1] - gap - (Math.floor(n / columns) + 1) * h - Math.floor(n / columns) * gap;
      drawFitted(page, items[index], x, y, w, h);
      if (border) page.drawRectangle({ x, y, width: w, height: h, borderWidth: 0.5, borderColor: rgb(0.6, 0.6, 0.6) });
    });
  }
  return doc;
}

const tools = [
  single("duplicate-pages", "Duplicate", "duplicated", [pages(), { key: "copies", label: "Extra copies", type: "number", value: 1, min: 1, max: 20 }], async (source, { values }) => {
    const wanted = new Set(chosen(values, source));
    const extra = Math.min(20, Math.max(1, num(values.copies, 1)));
    return copyOf(source, source.getPageIndices().flatMap((i) => (wanted.has(i) ? Array<number>(extra + 1).fill(i) : [i])));
  }),
  single("reverse-pages", "Reverse", "reversed", [], async (source) => copyOf(source, source.getPageIndices().reverse())),
  single("odd-or-even-pages", "Extract", "pages", [{ key: "keep", label: "Keep", type: "select", value: "odd", options: [["odd", "Odd pages (1, 3, 5)"], ["even", "Even pages (2, 4, 6)"]] }], async (source, { values }) => {
    const keep = source.getPageIndices().filter((i) => i % 2 === (values.keep === "odd" ? 0 : 1));
    if (!keep.length) throw new Error("There are no such pages.");
    return copyOf(source, keep);
  }),
  define({
    slug: "merge-front-and-back",
    files: { kinds: ["pdf"], multiple: true, min: 2, title: "Drop the fronts, then the backs" },
    fields: [{ key: "reverse", label: "Backs were scanned last page first", type: "checkbox", value: true }],
    action: "Interleave",
    async run({ files: [first, second], values }) {
      const doc = await PDFDocument.create();
      const a = await loadPdf(first);
      const b = await loadPdf(second);
      const fronts = await doc.copyPages(a, a.getPageIndices());
      const backs = await doc.copyPages(b, values.reverse ? b.getPageIndices().reverse() : b.getPageIndices());
      for (let i = 0; i < Math.max(fronts.length, backs.length); i++) {
        if (fronts[i]) doc.addPage(fronts[i]);
        if (backs[i]) doc.addPage(backs[i]);
      }
      return result(first, doc, "interleaved");
    },
  }),
  single("add-blank-pages", "Add pages", "padded", [pages("1", "Add after these pages (0 for the start)"), { key: "count", label: "Blank pages each time", type: "number", value: 1, min: 1, max: 50 }], async (source, { values }) => {
    const text = String(values.pages).trim();
    const start = /(^|,)\s*0\s*(,|$)/.test(text);
    const rest = text.split(",").filter((p) => p.trim() !== "0").join(",");
    const after = new Set(rest ? pickPages(rest, source.getPageCount()) : []);
    if (!start && !after.size) throw new Error("Say where to add the pages.");
    const count = Math.min(50, Math.max(1, num(values.count, 1)));
    const all = source.getPages();
    // Insert from the end so earlier positions do not shift.
    for (const i of [...after].sort((a, b) => b - a)) {
      const { width, height } = viewSize(all[i]);
      for (let n = 0; n < count; n++) source.insertPage(i + 1, [width, height]);
    }
    if (start) for (let n = 0; n < count; n++) source.insertPage(0, [viewSize(all[0]).width, viewSize(all[0]).height]);
    return source;
  }),
  define({
    slug: "remove-blank-pages",
    files: { kinds: ["pdf"], title: "Drop a PDF" },
    action: "Remove blanks",
    fields: [{ key: "ink", label: "Treat as blank below this much ink (%)", type: "range", value: 0.2, min: 0, max: 3, step: 0.1 }],
    async run({ files: [file], values, progress }) {
      const { doc, close } = await openForReading(file);
      const keep: number[] = [];
      try {
        for (let i = 0; i < doc.numPages; i++) {
          progress(`Checking page ${i + 1} of ${doc.numPages}`);
          const { canvas } = await renderPage(doc, i, 0.5);
          const data = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height).data;
          let ink = 0;
          for (let p = 0; p < data.length; p += 4) if (data[p] + data[p + 1] + data[p + 2] < 720) ink++;
          if ((ink / (data.length / 4)) * 100 > Number(values.ink)) keep.push(i);
        }
      } finally {
        await close();
      }
      const source = await loadPdf(file);
      if (!keep.length) throw new Error("Every page looks blank at this setting.");
      const removed = source.getPageCount() - keep.length;
      return result(file, await copyOf(source, keep), "no-blanks", removed ? `Removed ${plural(removed, "blank page")}` : "No blank pages found");
    },
  }),
  single("split-pages-in-half", "Split", "halves", [{ key: "cut", label: "Cut", type: "select", value: "v", options: [["v", "Down the middle (left, right)"], ["h", "Across the middle (top, bottom)"]] }], async (source, { values }) => {
    const doc = await PDFDocument.create();
    for (let i = 0; i < source.getPageCount(); i++) {
      const [a, b] = await doc.copyPages(source, [i, i]);
      [a, b].forEach((page, half) => {
        const r = values.cut === "v" ? viewRect(page, half / 2, 0, 0.5, 1) : viewRect(page, 0, half / 2, 1, 0.5);
        page.setMediaBox(r.x, r.y, r.width, r.height);
        page.setCropBox(r.x, r.y, r.width, r.height);
        doc.addPage(page);
      });
    }
    return doc;
  }),
  single("combine-into-one-page", "Combine", "one-page", [{ key: "gap", label: "Gap between pages (points)", type: "number", value: 0, min: 0, max: 100 }], async (source, { values }) => {
    const doc = await PDFDocument.create();
    const items = await embedUpright(doc, source.getPages());
    const gap = Math.max(0, num(values.gap, 0));
    const width = Math.max(...items.map((i) => i.width));
    const height = items.reduce((sum, i) => sum + i.height, gap * (items.length - 1));
    // PDF readers support pages up to 14400 points, so longer documents are scaled down.
    const scale = Math.min(1, 14400 / height, 14400 / width);
    const page = doc.addPage([width * scale, height * scale]);
    let top = height;
    for (const item of items) {
      top -= item.height;
      item.draw(page, ((width - item.width) / 2) * scale, top * scale, item.width * scale, item.height * scale);
      top -= gap;
    }
    return doc;
  }, lost),
  single("n-up", "Lay out", "n-up", [
    { key: "per", label: "Pages per sheet", type: "select", value: "4", options: [["2", "2"], ["4", "4"], ["6", "6"], ["9", "9"], ["16", "16"]] },
    paper,
    { key: "gap", label: "Gap (points)", type: "number", value: 12, min: 0, max: 72 },
    { key: "border", label: "Draw borders", type: "checkbox", value: false },
  ], async (source, { values }) => {
    const grid = ({ 2: [2, 1], 4: [2, 2], 6: [3, 2], 9: [3, 3], 16: [4, 4] } as Record<string, number[]>)[String(values.per)];
    const [w, h] = papers[values.paper as Paper];
    return sheets(source, source.getPageIndices(), grid[0], grid[1], grid[0] > grid[1] ? [h, w] : [w, h], num(values.gap, 12), Boolean(values.border));
  }, lost),
  single("booklet", "Make booklet", "booklet", [paper], async (source, { values }) => {
    const total = Math.ceil(source.getPageCount() / 4) * 4;
    const at = (n: number) => (n < source.getPageCount() ? n : null);
    const order: (number | null)[] = [];
    for (let i = 0; i < total / 2; i += 2) order.push(at(total - 1 - i), at(i), at(i + 1), at(total - 2 - i));
    const [w, h] = papers[values.paper as Paper];
    return sheets(source, order, 2, 1, [h, w], 0, false);
  }, "Print double sided, flip on the short edge, then fold the stack in half. " + lost),
  single("crop-pdf", "Crop", "cropped", [
    pages(),
    ...(["top", "right", "bottom", "left"] as const).map((side): Option => ({ key: side, label: `Cut from ${side} (%)`, type: "number", value: 5, min: 0, max: 90 })),
  ], async (source, { values }) => {
    const [t, r, b, l] = ["top", "right", "bottom", "left"].map((k) => Math.max(0, num(values[k], 0)) / 100);
    if (l + r >= 0.95 || t + b >= 0.95) throw new Error("That would crop away the whole page.");
    for (const i of chosen(values, source)) {
      const page = source.getPage(i);
      const box = viewRect(page, l, t, 1 - l - r, 1 - t - b);
      page.setCropBox(box.x, box.y, box.width, box.height);
    }
    return source;
  }, "Cropping hides content but does not delete it. Use Redact PDF to remove information."),
  single("resize-pages", "Resize", "resized", [paper], async (source, { values }) => {
    const doc = await PDFDocument.create();
    const [w, h] = papers[values.paper as Paper];
    for (const item of await embedUpright(doc, source.getPages())) {
      const size: [number, number] = item.width > item.height ? [h, w] : [w, h];
      drawFitted(doc.addPage(size), item, 0, 0, ...size);
    }
    return doc;
  }, lost),
  single("add-margins", "Add margins", "margins", [{ key: "margin", label: "Margin (points, 72 = 1 inch)", type: "number", value: 36, min: 1, max: 300 }], async (source, { values }) => {
    const doc = await PDFDocument.create();
    const m = Math.min(300, Math.max(1, num(values.margin, 36)));
    for (const item of await embedUpright(doc, source.getPages())) item.draw(doc.addPage([item.width + m * 2, item.height + m * 2]), m, m, item.width, item.height);
    return doc;
  }, lost),
  single("rotate-by-any-angle", "Rotate", "tilted", [{ key: "angle", label: "Angle (degrees, clockwise)", type: "number", value: 2, min: -359, max: 359, step: 0.5 }], async (source, { values }) => {
    // Each page is first redrawn upright in a scratch document, then placed once, tilted.
    const flat = await PDFDocument.create();
    for (const item of await embedUpright(flat, source.getPages())) {
      const sheet = flat.addPage([item.width, item.height]);
      // A blank page draws nothing, and a page with no content stream cannot be embedded.
      sheet.pushOperators(pushGraphicsState(), popGraphicsState());
      item.draw(sheet, 0, 0, item.width, item.height);
    }
    const doc = await PDFDocument.create();
    const turn = (-num(values.angle, 0) * Math.PI) / 180;
    const cos = Math.cos(turn);
    const sin = Math.sin(turn);
    for (const upright of await doc.embedPdf(await flat.save(), flat.getPageIndices())) {
      const width = Math.abs(upright.width * cos) + Math.abs(upright.height * sin);
      const height = Math.abs(upright.width * sin) + Math.abs(upright.height * cos);
      doc.addPage([width, height]).drawPage(upright, {
        x: width / 2 - (upright.width / 2) * cos + (upright.height / 2) * sin,
        y: height / 2 - (upright.width / 2) * sin - (upright.height / 2) * cos,
        rotate: degrees((turn * 180) / Math.PI),
      });
    }
    return doc;
  }, lost),
  define({
    slug: "overlay-pdf",
    files: { kinds: ["pdf"], multiple: true, min: 2, title: "Drop the document, then the overlay" },
    action: "Overlay",
    fields: [{ key: "repeat", label: "Overlay pages", type: "select", value: "first", options: [["first", "Repeat its first page"], ["match", "Match page for page"]] }],
    note: "Useful for letterheads and stamps. The overlay is drawn on top.",
    async run({ files: [base, top], values }) {
      const doc = await loadPdf(base);
      const items = await embedUpright(doc, (await loadPdf(top)).getPages());
      doc.getPages().forEach((page, i) => {
        const item = items[values.repeat === "first" ? 0 : i];
        if (!item) return;
        const { width, height } = viewSize(page);
        // Draw on a page of the visible size, then place that upright over the target.
        const turn = ((page.getRotation().angle % 360) + 360) % 360;
        if (turn === 0) {
          const box = page.getCropBox();
          drawFitted(page, item, box.x, box.y, width, height);
        } else {
          const box = page.getCropBox();
          page.setRotation(degrees(0));
          drawFitted(page, item, box.x, box.y, box.width, box.height);
          page.setRotation(degrees(turn));
        }
      });
      return result(base, doc, "overlaid");
    },
  }),
  single("posterize-pdf", "Make poster", "poster", [
    { key: "columns", label: "Sheets across", type: "number", value: 2, min: 1, max: 6 },
    { key: "rows", label: "Sheets down", type: "number", value: 2, min: 1, max: 6 },
  ], async (source, { values }) => {
    const columns = Math.min(6, Math.max(1, Math.floor(num(values.columns, 2))));
    const rows = Math.min(6, Math.max(1, Math.floor(num(values.rows, 2))));
    if (source.getPageCount() * columns * rows > 500) throw new Error("That would create more than 500 pages.");
    const doc = await PDFDocument.create();
    for (const item of await embedUpright(doc, source.getPages()))
      for (let r = 0; r < rows; r++)
        for (let c = 0; c < columns; c++) item.draw(doc.addPage([item.width, item.height]), -c * item.width, -(rows - 1 - r) * item.height, item.width * columns, item.height * rows);
    return doc;
  }, lost),
  single("header-and-footer", "Add", "headed", [
    { key: "header", label: "Header", type: "text", value: "" },
    { key: "footer", label: "Footer", type: "text", value: "Page {page} of {total}" },
    { key: "align", label: "Align", type: "select", value: "c", options: [["l", "Left"], ["c", "Centre"], ["r", "Right"]] },
    fontSize,
    pages(),
  ], async (source, { values }) => {
    if (!values.header && !values.footer) throw new Error("Enter a header or a footer.");
    const stamp = await stamper(source);
    for (const i of chosen(values, source)) {
      const fill = (t: string) => t.replaceAll("{page}", String(i + 1)).replaceAll("{total}", String(source.getPageCount())).replaceAll("{date}", new Date().toLocaleDateString());
      await stamp(source.getPage(i), fill(String(values.header)), `t${values.align}`, num(values.size, 11));
      await stamp(source.getPage(i), fill(String(values.footer)), `b${values.align}`, num(values.size, 11));
    }
    return source;
  }, "Use {page}, {total} and {date} as placeholders."),
  single("add-date", "Add date", "dated", [
    { key: "date", label: "Date (blank for today)", type: "text", value: "" },
    { key: "format", label: "Format", type: "select", value: "long", options: [["long", "5 December 2026"], ["iso", "2026-12-05"], ["short", "05/12/2026"], ["us", "12/05/2026"]] },
    position("tr"),
    fontSize,
    pages("1", "Pages (blank for all)"),
  ], async (source, { values }) => {
    const date = values.date ? new Date(`${values.date}T12:00:00`) : new Date();
    let text = String(values.date);
    if (!Number.isNaN(date.getTime())) {
      const iso = [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")];
      text = values.format === "iso" ? iso.join("-") : values.format === "short" ? `${iso[2]}/${iso[1]}/${iso[0]}` : values.format === "us" ? `${iso[1]}/${iso[2]}/${iso[0]}` : date.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
    }
    const stamp = await stamper(source);
    for (const i of chosen(values, source)) await stamp(source.getPage(i), text, String(values.position), num(values.size, 11));
    return source;
  }),
  define({
    slug: "bates-numbering",
    files: { kinds: ["pdf"], multiple: true, title: "Drop one or more PDFs" },
    action: "Number",
    fields: [
      { key: "prefix", label: "Prefix", type: "text", value: "DOC-" },
      { key: "suffix", label: "Suffix", type: "text", value: "" },
      { key: "start", label: "First number", type: "number", value: 1, min: 0 },
      { key: "digits", label: "Digits", type: "number", value: 6, min: 1, max: 12 },
      position("br"),
      fontSize,
    ],
    note: "Numbering continues across files in the order shown.",
    async run({ files, values, progress }) {
      let n = Math.max(0, num(values.start, 1));
      const out = [];
      for (const [i, file] of files.entries()) {
        progress(`File ${i + 1} of ${files.length}`);
        const doc = await loadPdf(file);
        const stamp = await stamper(doc);
        for (const page of doc.getPages()) await stamp(page, `${values.prefix}${String(n++).padStart(Math.min(12, num(values.digits, 6)), "0")}${values.suffix}`, String(values.position), num(values.size, 11));
        out.push({ name: `${baseName(file.name)}-bates.pdf`, blob: await pdfBlob(doc) });
      }
      return { files: out, note: `Last number used: ${n - 1}` };
    },
  }),
  single("flatten-pdf", "Flatten", "flattened", [], async (source) => {
    const form = source.getForm();
    if (!form.getFields().length) throw new Error("This PDF has no form fields to flatten.");
    form.flatten();
    return source;
  }, "Form fields become ordinary page content and can no longer be edited."),
  single("remove-annotations", "Remove", "clean", [{ key: "links", label: "Keep links", type: "checkbox", value: true }], async (source, { values }) => {
    let removed = 0;
    for (const page of source.getPages()) {
      const list = page.node.Annots();
      if (!list) continue;
      for (let i = list.size() - 1; i >= 0; i--) {
        const annot = list.lookupMaybe(i, PDFDict);
        const type = annot?.get(PDFName.of("Subtype"))?.toString();
        if (type === "/Widget" || (values.links && type === "/Link")) continue;
        list.remove(i);
        removed++;
      }
    }
    if (!removed) throw new Error("No annotations found.");
    return source;
  }, "Form fields are kept. Use Flatten PDF for those."),
  single("grayscale-pdf", "Convert", "grayscale", [], async (source) => {
    for (const page of source.getPages()) {
      // pdf-lib has no Saturation blend mode, so the graphics state is written directly.
      const { x, y, width, height } = page.getCropBox();
      const state = page.node.newExtGState("Gray", source.context.register(source.context.obj({ Type: "ExtGState", BM: "Saturation" })));
      page.pushOperators(pushGraphicsState(), setGraphicsState(state), setFillingGrayscaleColor(0.5), rectangle(x, y, width, height), fill(), popGraphicsState());
    }
    return source;
  }, "A grey saturation layer is placed on each page, so text stays selectable. The original colour data remains in the file."),
  define({
    slug: "invert-pdf-colors",
    files: { kinds: ["pdf"], title: "Drop a PDF" },
    action: "Invert",
    fields: [{ key: "dpi", label: "Resolution (DPI)", type: "range", value: 130, min: 70, max: 220, step: 10 }],
    note: "Pages become images, so text can no longer be selected.",
    async run({ files: [file], values, progress }) {
      const doc = await rasterize(file, Number(values.dpi), 0.85, progress, (_, canvas) => {
        const ctx = canvas.getContext("2d")!;
        ctx.globalCompositeOperation = "difference";
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      });
      return result(file, doc, "inverted");
    },
  }),
  single("pdf-background-color", "Apply", "tinted", [{ key: "color", label: "Background colour", type: "color", value: "#fdf3d8" }, pages()], async (source, { values }) => {
    for (const i of chosen(values, source)) {
      const page = source.getPage(i);
      page.drawRectangle({ ...page.getCropBox(), color: pdfColor(String(values.color)), blendMode: BlendMode.Multiply });
    }
    return source;
  }, "The colour is multiplied over the page: white areas take the colour and dark text stays dark."),
  single("page-labels", "Set labels", "labelled", [
    { key: "front", label: "Front pages numbered i, ii, iii", type: "number", value: 0, min: 0 },
    { key: "style", label: "Main numbering", type: "select", value: "D", options: [["D", "1, 2, 3"], ["R", "I, II, III"], ["r", "i, ii, iii"], ["A", "A, B, C"], ["a", "a, b, c"]] },
    { key: "prefix", label: "Prefix", type: "text", value: "" },
    { key: "start", label: "Start at", type: "number", value: 1, min: 1 },
  ], async (source, { values }) => {
    const ctx = source.context;
    const nums = PDFArray.withContext(ctx);
    const front = Math.min(source.getPageCount() - 1, Math.max(0, Math.floor(num(values.front, 0))));
    if (front) {
      nums.push(ctx.obj(0));
      nums.push(ctx.obj({ S: "r" }));
    }
    nums.push(ctx.obj(front));
    const main = ctx.obj({ S: String(values.style), St: Math.max(1, Math.floor(num(values.start, 1))) });
    if (values.prefix) main.set(PDFName.of("P"), PDFHexString.fromText(String(values.prefix)));
    nums.push(main);
    source.catalog.set(PDFName.of("PageLabels"), ctx.obj({ Nums: nums }));
    return source;
  }, "Labels are the page numbers shown by your PDF reader. Nothing is printed on the pages."),
];

export default Object.fromEntries(tools);
