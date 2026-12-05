"use client";

import DOMPurify from "dompurify";
import { marked } from "marked";
import type { Option } from "@/components/tool/Runner";
import { encode, makeCanvas, textImage } from "@/lib/canvas";
import { baseName, textBlob, plural } from "@/lib/files";
import { flowToPdf, htmlToBlocks, textToBlocks, type Block, type FlowOptions } from "@/lib/flow";
import { officeToBlocks, openZip, tags, writeDocx, type Paragraph } from "@/lib/office";
import { loadPdf, openForReading, pdfBlob, renderPage, type Reader } from "@/lib/pdf";
import { canEncode, paperOptions, type Paper } from "@/lib/pdf-layout";
import { pageLines, paragraphs } from "@/lib/pdf-text";
import { define } from "./define";

const layout: Option[] = [
  { key: "paper", label: "Paper", type: "select", value: "a4", options: paperOptions },
  { key: "size", label: "Font size", type: "number", value: 11, min: 7, max: 24 },
  { key: "family", label: "Font", type: "select", value: "sans", options: [["sans", "Sans serif"], ["serif", "Serif"], ["mono", "Monospace"]] },
  { key: "margin", label: "Margin (points)", type: "number", value: 56, min: 18, max: 144 },
];
const options = (v: Record<string, string | number | boolean>, progress: (m: string) => void): FlowOptions => ({
  paper: v.paper as Paper,
  size: Math.min(24, Math.max(7, Number(v.size) || 11)),
  family: v.family as FlowOptions["family"],
  margin: Math.min(144, Math.max(18, Number(v.margin) || 56)),
  progress,
});
const asPdf = async (name: string, blocks: Block[], o: FlowOptions) => {
  if (!blocks.length) throw new Error("There is nothing to put on the page.");
  const doc = await flowToPdf(blocks, o);
  return { files: [{ name: `${name}.pdf`, blob: await pdfBlob(doc) }], note: plural(doc.getPageCount(), "page") };
};

const sanitise = (html: string) => DOMPurify.sanitize(html, { ADD_DATA_URI_TAGS: ["img"] });

const fromText = (slug: string, label: string, sample: string, kinds: string[], toBlocks: (text: string, size: number) => Block[]) =>
  define({
    slug,
    files: { kinds, title: "Open a file, or write below" },
    input: { label, sample },
    fields: layout,
    action: "Create PDF",
    note: "The layout keeps headings, lists, tables, bold and italic. Other styling is simplified.",
    run: ({ text, values, progress }) => {
      const o = options(values, progress);
      return asPdf("document", toBlocks(text, o.size!), o);
    },
  });

/** Slides are rebuilt from their text boxes and pictures; themes, charts and effects are not reproduced. */
async function slides(file: File, progress: (m: string) => void) {
  const zip = await openZip(file);
  const list = zip.names.filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a, b) => Number(a.match(/\d+(?=\.xml)/)) - Number(b.match(/\d+(?=\.xml)/)));
  if (!list.length) throw new Error("No slides found. Choose a .pptx file.");
  const size = tags(zip.xml("ppt/presentation.xml"), "p:sldSz")[0];
  const EMU = 12700;
  const width = Number(size?.getAttribute("cx") ?? 9144000) / EMU;
  const height = Number(size?.getAttribute("cy") ?? 6858000) / EMU;
  const { PDFDocument, rgb, StandardFonts } = await import("@cantoo/pdf-lib");
  const doc = await PDFDocument.create();
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const heavy = await doc.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(0.07, 0.07, 0.07);
  const png = async (canvas: HTMLCanvasElement) => doc.embedPng(new Uint8Array(await (await encode(canvas, "image/png")).arrayBuffer()));
  for (const [i, path] of list.entries()) {
    progress(`Slide ${i + 1} of ${list.length}`);
    const slide = zip.xml(path)!;
    const rels = new Map(tags(zip.xml(path.replace("slides/", "slides/_rels/") + ".rels"), "Relationship").map((r) => [r.getAttribute("Id"), r.getAttribute("Target") ?? ""]));
    const page = doc.addPage([width, height]);
    let flowY = 40;
    for (const shape of [...slide.getElementsByTagName("*")].filter((e) => e.tagName === "p:sp" || e.tagName === "p:pic")) {
      const off = tags(shape, "a:off")[0];
      const ext = tags(shape, "a:ext").find((e) => e.hasAttribute("cx"));
      const x = off ? Number(off.getAttribute("x")) / EMU : 40;
      const y = off ? Number(off.getAttribute("y")) / EMU : flowY;
      const w = ext ? Number(ext.getAttribute("cx")) / EMU : width - 80;
      const h = ext ? Number(ext.getAttribute("cy")) / EMU : 0;
      if (shape.tagName === "p:pic") {
        const target = rels.get(tags(shape, "a:blip")[0]?.getAttribute("r:embed") ?? "");
        const bytes = target ? (zip.bytes(`ppt/${target.replace(/^(\.\.\/|\/ppt\/)/, "")}`) as Uint8Array<ArrayBuffer> | undefined) : undefined;
        if (!bytes) continue;
        try {
          let picture;
          if (/\.jpe?g$/i.test(target!)) picture = await doc.embedJpg(bytes);
          else {
            const bitmap = await createImageBitmap(new Blob([bytes]));
            const { canvas, ctx } = makeCanvas(bitmap.width, bitmap.height);
            ctx.drawImage(bitmap, 0, 0);
            picture = await png(canvas);
          }
          const tall = h || (w * picture.height) / picture.width;
          page.drawImage(picture, { x, y: height - y - tall, width: w, height: tall });
        } catch {
          // Vector formats such as EMF cannot be decoded by the browser.
        }
        continue;
      }
      const title = tags(shape, "p:ph").some((p) => /title/i.test(p.getAttribute("type") ?? ""));
      let lineY = y + 4;
      for (const paragraph of tags(shape, "a:p")) {
        const props = tags(paragraph, "a:rPr")[0];
        const points = Number(props?.getAttribute("sz") ?? (title ? 3200 : 1800)) / 100;
        const font = title || props?.getAttribute("b") === "1" ? heavy : regular;
        const align = tags(paragraph, "a:pPr")[0]?.getAttribute("algn");
        const space = font.widthOfTextAtSize(" ", points);
        // Words the built-in font cannot encode (other scripts, emoji) are placed as pictures.
        const words = await Promise.all(
          tags(paragraph, "a:t").map((t) => t.textContent).join("").split(/\s+/).filter(Boolean).map(async (text) => {
            if (canEncode(font, text)) return { width: font.widthOfTextAtSize(text, points), draw: (at: number, base: number) => page.drawText(text, { x: at, y: base, size: points, font, color: ink }) };
            const picture = await png(textImage(text, 48, "#111111"));
            const wide = (picture.width / 48) * points;
            return { width: wide - 0.4 * points, draw: (at: number, base: number) => page.drawImage(picture, { x: at - 0.2 * points, y: base - 0.4 * points, width: wide, height: points * 1.3 }) };
          }),
        );
        const lines: (typeof words)[] = [[]];
        let used = 0;
        for (const word of words) {
          if (lines.at(-1)!.length && used + space + word.width > w - 12) {
            lines.push([]);
            used = 0;
          }
          used += (lines.at(-1)!.length ? space : 0) + word.width;
          lines.at(-1)!.push(word);
        }
        for (const line of lines) {
          const long = line.reduce((sum, word) => sum + word.width, 0) + space * Math.max(0, line.length - 1);
          let at = x + 6 + (align === "ctr" ? Math.max(0, w - 12 - long) / 2 : align === "r" ? Math.max(0, w - 12 - long) : 0);
          for (const word of line) {
            word.draw(at, height - lineY - points * 0.85);
            at += word.width + space;
          }
          lineY += points * 1.25;
        }
      }
      flowY = Math.max(flowY, lineY + 8);
    }
  }
  return doc;
}

const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Pictures drawn on a page, as PNG files. */
async function pageImages(doc: Reader, index: number) {
  const { OPS } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const page = await doc.getPage(index + 1);
  const list = await page.getOperatorList();
  const names = new Set<string>();
  list.fnArray.forEach((fn, i) => {
    if (fn === OPS.paintImageXObject) names.add(list.argsArray[i][0]);
  });
  const images: Blob[] = [];
  for (const name of names) {
    const store = name.startsWith("g_") ? page.commonObjs : page.objs;
    const img = await new Promise<any>((resolve) => store.get(name, resolve));
    if (!img?.width || img.width * img.height < 64) continue;
    const { canvas, ctx } = makeCanvas(img.width, img.height);
    if (img.bitmap) ctx.drawImage(img.bitmap, 0, 0);
    else if (img.data) {
      const rgba = ctx.createImageData(img.width, img.height);
      if (img.kind === 3) rgba.data.set(img.data);
      else if (img.kind === 2) for (let s = 0, d = 0; d < rgba.data.length; s += 3, d += 4) rgba.data.set([img.data[s], img.data[s + 1], img.data[s + 2], 255], d);
      else {
        const stride = Math.ceil(img.width / 8);
        for (let y = 0; y < img.height; y++)
          for (let x = 0; x < img.width; x++) {
            const on = img.data[y * stride + (x >> 3)] & (128 >> (x & 7)) ? 255 : 0;
            rgba.data.set([on, on, on, 255], (y * img.width + x) * 4);
          }
      }
      ctx.putImageData(rgba, 0, 0);
    } else continue;
    images.push(await encode(canvas, "image/png"));
  }
  return images;
}

const permissions: Option[] = [
  { key: "print", label: "Allow printing", type: "checkbox", value: true },
  { key: "copy", label: "Allow copying text", type: "checkbox", value: false },
  { key: "modify", label: "Allow editing", type: "checkbox", value: false },
  { key: "annotate", label: "Allow comments", type: "checkbox", value: false },
  { key: "fill", label: "Allow filling forms", type: "checkbox", value: true },
];
const allowed = (v: Record<string, string | number | boolean>) => ({
  printing: v.print ? ("highResolution" as const) : undefined,
  copying: Boolean(v.copy),
  modifying: Boolean(v.modify),
  annotating: Boolean(v.annotate),
  fillingForms: Boolean(v.fill),
});
const secret = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");

const tools = [
  fromText("text-to-pdf", "Text", "Meeting notes\n\n1. Review the budget\n2. Plan the next release", ["text"], (text) => textToBlocks(text)),
  fromText("markdown-to-pdf", "Markdown", "# Report\n\nSome **bold** and *italic* text.\n\n- One\n- Two\n\n| Item | Cost |\n| --- | --- |\n| Tea | 3 |", ["text"], (text, size) => htmlToBlocks(sanitise(marked.parse(text, { async: false })), size)),
  fromText("html-to-pdf", "HTML", "<h1>Hello</h1><p>This came from <strong>HTML</strong>.</p>", ["text"], (text, size) => htmlToBlocks(sanitise(text), size)),
  define({
    slug: "word-to-pdf",
    files: { kinds: ["any"], title: "Drop a Word document (.docx)" },
    fields: layout,
    action: "Convert",
    note: "Text, headings, lists, tables and pictures are kept. Exact Word layout is not reproduced.",
    async run({ files: [file], values, progress }) {
      if (!/\.docx$/i.test(file.name)) throw new Error("Choose a .docx file. Older .doc files are not supported.");
      const mammoth = await import("mammoth");
      const { value } = await mammoth.convertToHtml({ arrayBuffer: await file.arrayBuffer() }).catch(() => {
        throw new Error("This Word document could not be read.");
      });
      const o = options(values, progress);
      return asPdf(baseName(file.name), htmlToBlocks(sanitise(value), o.size), o);
    },
  }),
  define({
    slug: "powerpoint-to-pdf",
    files: { kinds: ["any"], title: "Drop a presentation (.pptx)" },
    action: "Convert",
    note: "Slides keep their text boxes and pictures, and text stays selectable. Themes, shapes, charts and effects are not reproduced.",
    async run({ files: [file], progress }) {
      const doc = await slides(file, progress);
      return { files: [{ name: `${baseName(file.name)}.pdf`, blob: await pdfBlob(doc) }], note: plural(doc.getPageCount(), "slide") };
    },
  }),
  define({
    slug: "office-to-pdf",
    files: { kinds: ["any"], title: "Drop .xlsx, .odt, .ods, .odp or .rtf" },
    fields: layout,
    action: "Convert",
    note: "Content is extracted and laid out again. Formulas show their last saved value; formatting is simplified.",
    async run({ files: [file], values, progress }) {
      return asPdf(baseName(file.name), await officeToBlocks(file), options(values, progress));
    },
  }),
  define({
    slug: "pdf-to-word",
    files: { kinds: ["pdf"], title: "Drop a PDF" },
    action: "Convert",
    note: "Text is rebuilt into paragraphs and headings. Pictures, tables and exact layout are not kept.",
    async run({ files: [file], progress }) {
      const { doc, close } = await openForReading(file);
      try {
        const all: Paragraph[] = [];
        for (let i = 0; i < doc.numPages; i++) {
          progress(`Page ${i + 1} of ${doc.numPages}`);
          paragraphs(await pageLines(doc, i)).forEach((p, n) => all.push({ ...p, pageBreak: i > 0 && n === 0 }));
        }
        if (!all.length) throw new Error("No text found. Try OCR PDF first for scanned pages.");
        return { files: [{ name: `${baseName(file.name)}.docx`, blob: writeDocx(all) }], note: `${all.length} paragraphs` };
      } finally {
        await close();
      }
    },
  }),
  define({
    slug: "pdf-to-html",
    files: { kinds: ["pdf"], title: "Drop a PDF" },
    action: "Convert",
    fields: [{ key: "pictures", label: "Include a picture of each page", type: "checkbox", value: false }],
    async run({ files: [file], values, progress }) {
      const { doc, close } = await openForReading(file);
      try {
        const sections = [];
        for (let i = 0; i < doc.numPages; i++) {
          progress(`Page ${i + 1} of ${doc.numPages}`);
          const picture = values.pictures ? `<img alt="Page ${i + 1}" src="${(await renderPage(doc, i, 1.3)).canvas.toDataURL("image/jpeg", 0.8)}">` : "";
          const text = paragraphs(await pageLines(doc, i)).map((p) => (p.heading ? `<h2>${escape(p.text)}</h2>` : `<p>${escape(p.text)}</p>`)).join("\n");
          sections.push(`<section>\n${picture}\n${text}\n</section>`);
        }
        const html = `<!doctype html>\n<html><head><meta charset="utf-8"><title>${escape(baseName(file.name))}</title><style>body{max-width:46rem;margin:2rem auto;padding:0 1rem;font:16px/1.6 system-ui}img{max-width:100%}section{border-bottom:1px solid #ddd}</style></head><body>\n${sections.join("\n")}\n</body></html>`;
        return { files: [{ name: `${baseName(file.name)}.html`, blob: textBlob(html, "text/html") }] };
      } finally {
        await close();
      }
    },
  }),
  define({
    slug: "extract-pdf-images",
    files: { kinds: ["pdf"], title: "Drop a PDF" },
    action: "Extract images",
    async run({ files: [file], progress }) {
      const { doc, close } = await openForReading(file);
      try {
        const files = [];
        for (let i = 0; i < doc.numPages; i++) {
          progress(`Page ${i + 1} of ${doc.numPages}`);
          for (const [n, blob] of (await pageImages(doc, i)).entries()) files.push({ name: `${baseName(file.name)}-p${i + 1}-${n + 1}.png`, blob });
        }
        if (!files.length) throw new Error("No embedded pictures found. Use PDF to Images to save whole pages.");
        return { files, note: `${files.length} pictures` };
      } finally {
        await close();
      }
    },
  }),
  define({
    slug: "pdf-page-screenshot",
    files: { kinds: ["pdf"], title: "Drop a PDF" },
    action: "Capture",
    fields: [
      { key: "page", label: "Page", type: "number", value: 1, min: 1 },
      { key: "scale", label: "Sharpness", type: "select", value: "2", options: [["1", "1×"], ["2", "2×"], ["3", "3×"], ["4", "4×"]] },
    ],
    async run({ files: [file], values }) {
      const { doc, close } = await openForReading(file);
      try {
        const n = Math.floor(Number(values.page));
        if (!(n >= 1 && n <= doc.numPages)) throw new Error(`Choose a page from 1 to ${doc.numPages}.`);
        const { canvas } = await renderPage(doc, n - 1, Number(values.scale));
        return { files: [{ name: `${baseName(file.name)}-page-${n}.png`, blob: await encode(canvas, "image/png") }], note: `${canvas.width} × ${canvas.height}` };
      } finally {
        await close();
      }
    },
  }),
  define({
    slug: "change-pdf-password",
    files: { kinds: ["pdf"], title: "Drop a protected PDF" },
    action: "Change password",
    fields: [
      { key: "old", label: "Current password", type: "password", value: "" },
      { key: "next", label: "New password", type: "password", value: "" },
      { key: "again", label: "Repeat new password", type: "password", value: "" },
    ],
    async run({ files: [file], values }) {
      const next = String(values.next);
      if (next.length < 4) throw new Error("Use at least 4 characters.");
      if (next !== values.again) throw new Error("The new passwords do not match.");
      const doc = await loadPdf(file, String(values.old));
      doc.encrypt({ userPassword: next, ownerPassword: secret(), permissions: { printing: "highResolution", copying: true, modifying: true, annotating: true, fillingForms: true } });
      return { files: [{ name: `${baseName(file.name)}-new-password.pdf`, blob: await pdfBlob(doc) }] };
    },
  }),
  define({
    slug: "restrict-pdf-permissions",
    files: { kinds: ["pdf"], title: "Drop a PDF" },
    action: "Apply",
    fields: permissions,
    note: "The file opens without a password. Restrictions are requests that most readers honour, not strong protection.",
    async run({ files: [file], values }) {
      const doc = await loadPdf(file);
      doc.encrypt({ userPassword: "", ownerPassword: secret(), permissions: allowed(values) });
      return { files: [{ name: `${baseName(file.name)}-restricted.pdf`, blob: await pdfBlob(doc) }] };
    },
  }),
];

export default Object.fromEntries(tools);
