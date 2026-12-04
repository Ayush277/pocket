/** A small document layout engine: blocks of text, tables and pictures flowed onto PDF pages. */
import { PDFDocument, PDFFont, PDFImage, PDFPage, rgb, StandardFonts } from "@cantoo/pdf-lib";
import { dataUrlBytes, encode, loadImage, makeCanvas, textImage } from "./canvas";
import { canEncode, papers, type Paper } from "./pdf-layout";

export type Run = { text: string; bold?: boolean; italic?: boolean; mono?: boolean };
export type Block =
  | { type: "text"; runs: Run[]; size?: number; indent?: number; bullet?: string; gap?: number }
  | { type: "code"; text: string }
  | { type: "table"; rows: string[][] }
  | { type: "image"; src: string }
  | { type: "rule" }
  | { type: "break" };

export type FlowOptions = { paper?: Paper; margin?: number; size?: number; family?: "sans" | "serif" | "mono"; progress?: (m: string) => void };

const families = {
  sans: [StandardFonts.Helvetica, StandardFonts.HelveticaBold, StandardFonts.HelveticaOblique, StandardFonts.HelveticaBoldOblique],
  serif: [StandardFonts.TimesRoman, StandardFonts.TimesRomanBold, StandardFonts.TimesRomanItalic, StandardFonts.TimesRomanBoldItalic],
  mono: [StandardFonts.Courier, StandardFonts.CourierBold, StandardFonts.CourierOblique, StandardFonts.CourierBoldOblique],
};

export async function flowToPdf(blocks: Block[], { paper = "a4", margin = 56, size = 11, family = "sans", progress }: FlowOptions = {}) {
  const doc = await PDFDocument.create();
  const fonts: PDFFont[] = [];
  for (const f of [...families[family], ...families.mono.slice(0, 2)]) fonts.push(await doc.embedFont(f));
  const [width, height] = papers[paper];
  const content = width - margin * 2;
  let page!: PDFPage;
  let y = 0;
  const newPage = () => {
    page = doc.addPage([width, height]);
    y = height - margin;
    if (doc.getPageCount() > 1000) throw new Error("That is more than 1000 pages.");
  };
  newPage();
  const room = (needed: number) => {
    if (y - needed < margin) newPage();
  };

  // Words the built-in fonts cannot encode (other scripts, emoji) are drawn as pictures.
  const pictures = new Map<string, PDFImage>();
  const fontFor = (r: Run) => (r.mono ? fonts[r.bold ? 5 : 4] : fonts[(r.bold ? 1 : 0) + (r.italic ? 2 : 0)]);
  async function measure(word: string, run: Run, s: number) {
    const font = fontFor(run);
    if (canEncode(font, word)) return { width: font.widthOfTextAtSize(word, s), draw: (x: number, base: number) => page.drawText(word, { x, y: base, size: s, font, color: rgb(0.07, 0.07, 0.07) }) };
    let image = pictures.get(word);
    if (!image) pictures.set(word, (image = await doc.embedPng(await dataUrlBytes(textImage(word, 48, "#111111").toDataURL()))));
    const w = (image.width / 48) * s - 0.4 * s;
    return { width: w, draw: (x: number, base: number) => page.drawImage(image!, { x: x - 0.2 * s, y: base - 0.4 * s, width: (image!.width / 48) * s, height: s * 1.3 }) };
  }

  async function lines(runs: Run[], s: number, max: number) {
    const out: { x: number; draw: (x: number, base: number) => void }[][] = [[]];
    let x = 0;
    const wrap = () => {
      out.push([]);
      x = 0;
    };
    for (const run of runs) {
      for (const token of run.text.replace(/\t/g, "    ").split(/(\n| +)/)) {
        if (!token) continue;
        if (token === "\n") {
          wrap();
          continue;
        }
        if (token[0] === " ") {
          if (x) x += fontFor(run).widthOfTextAtSize(" ", s) * token.length;
          continue;
        }
        let word = await measure(token, run, s);
        if (word.width > max) {
          // Break a very long word, such as a link or unspaced script, into characters.
          for (const ch of token) {
            const c = await measure(ch, run, s);
            if (x + c.width > max) wrap();
            out.at(-1)!.push({ x, draw: c.draw });
            x += c.width;
          }
          continue;
        }
        if (x && x + word.width > max) wrap();
        out.at(-1)!.push({ x, draw: word.draw });
        x += word.width;
      }
    }
    return out;
  }

  async function paint(runs: Run[], s: number, left: number, max: number, bullet?: string) {
    const all = await lines(runs, s, max);
    for (const [i, line] of all.entries()) {
      room(s * 1.4);
      y -= s * 1.4;
      if (!i && bullet) (await measure(bullet, {  text: bullet }, s)).draw(left - s * 1.4, y + s * 0.3);
      line.forEach((w) => w.draw(left + w.x, y + s * 0.3));
    }
  }

  for (const [n, block] of blocks.entries()) {
    if (n % 40 === 0) progress?.(`Laying out ${Math.round((n / blocks.length) * 100)}%`);
    if (block.type === "break") newPage();
    else if (block.type === "rule") {
      room(18);
      y -= 9;
      page.drawLine({ start: { x: margin, y }, end: { x: width - margin, y }, thickness: 0.6, color: rgb(0.7, 0.7, 0.7) });
      y -= 9;
    } else if (block.type === "text") {
      const s = block.size ?? size;
      const indent = block.indent ?? 0;
      await paint(block.runs, s, margin + indent, content - indent, block.bullet);
      y -= block.gap ?? s * 0.6;
    } else if (block.type === "code") {
      for (const line of block.text.replace(/\n$/, "").split("\n")) {
        for (const wrapped of await lines([{ text: line.replace(/ /g, " ") || " ", mono: true }], size * 0.9, content - 16)) {
          room(size * 1.25);
          y -= size * 1.25;
          page.drawRectangle({ x: margin, y, width: content, height: size * 1.25, color: rgb(0.95, 0.95, 0.95) });
          wrapped.forEach((w) => w.draw(margin + 8 + w.x, y + size * 0.3));
        }
      }
      y -= size * 0.6;
    } else if (block.type === "table") {
      const columns = Math.max(1, ...block.rows.map((r) => r.length));
      const cell = content / columns;
      const s = Math.max(6, Math.min(size * 0.9, cell / 7));
      for (const [r, row] of block.rows.entries()) {
        const cells = [];
        for (let c = 0; c < columns; c++) cells.push(await lines([{ text: row[c] ?? "", bold: r === 0 }], s, Math.max(4, cell - 8)));
        const tall = Math.min(height - margin * 2, Math.max(...cells.map((c) => c.length)) * s * 1.35 + 8);
        room(tall);
        cells.forEach((c, i) => {
          page.drawRectangle({ x: margin + i * cell, y: y - tall, width: cell, height: tall, borderWidth: 0.5, borderColor: rgb(0.75, 0.75, 0.75) });
          c.slice(0, Math.floor((tall - 8) / (s * 1.35) + 0.01)).forEach((line, k) => line.forEach((w) => w.draw(margin + i * cell + 4 + w.x, y - 4 - (k + 1) * s * 1.35 + s * 0.35)));
        });
        y -= tall;
      }
      y -= size * 0.8;
    } else if (block.type === "image") {
      try {
        const blob = await (await fetch(block.src)).blob();
        const img = await loadImage(blob);
        const { canvas, ctx } = makeCanvas(img.width, img.height);
        ctx.drawImage(img, 0, 0);
        const embedded = await doc.embedPng(new Uint8Array(await (await encode(canvas, "image/png")).arrayBuffer()));
        const scale = Math.min(0.75, content / img.width, (height - margin * 2) / img.height);
        room(img.height * scale);
        y -= img.height * scale;
        page.drawImage(embedded, { x: margin, y, width: img.width * scale, height: img.height * scale });
        y -= size;
      } catch {
        await paint([{ text: "[picture could not be read]", italic: true }], size, margin, content);
      }
    }
  }
  return doc;
}

const headings: Record<string, number> = { H1: 2, H2: 1.6, H3: 1.3, H4: 1.15, H5: 1, H6: 1 };

/** Turns HTML into layout blocks. Styling beyond structure, bold and italic is ignored; remote pictures are skipped. */
export function htmlToBlocks(html: string, size = 11): Block[] {
  const body = new DOMParser().parseFromString(html, "text/html").body;
  const blocks: Block[] = [];
  let runs: Run[] = [];
  let context: { size?: number; indent?: number; bullet?: string } = {};
  const flush = () => {
    if (runs.some((r) => r.text.trim())) {
      runs[0] = { ...runs[0], text: runs[0].text.replace(/^\s+/, "") };
      blocks.push({ type: "text", runs, ...context, gap: context.bullet ? 2 : undefined });
      context = { ...context, bullet: undefined };
    }
    runs = [];
  };
  function walk(node: Node, style: Omit<Run, "text">, depth: number) {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = node.textContent!.replace(/\s+/g, " ");
      if (text) runs.push({ ...style, text });
      return;
    }
    if (!(node instanceof Element)) return;
    const tag = node.tagName;
    const children = (s = style, d = depth) => node.childNodes.forEach((c) => walk(c, s, d));
    if (/^(SCRIPT|STYLE|TEMPLATE|NOSCRIPT|HEAD|IFRAME|SVG)$/i.test(tag)) return;
    if (tag === "BR") return void runs.push({ ...style, text: "\n" });
    if (tag === "HR") return flush(), void blocks.push({ type: "rule" });
    if (tag === "IMG") {
      const src = node.getAttribute("src") ?? "";
      if (src.startsWith("data:image/")) flush(), blocks.push({ type: "image", src });
      return;
    }
    if (tag === "PRE") return flush(), void blocks.push({ type: "code", text: node.textContent ?? "" });
    if (tag === "TABLE") {
      flush();
      const rows = [...node.querySelectorAll("tr")].map((tr) => [...tr.querySelectorAll("th,td")].map((c) => c.textContent!.replace(/\s+/g, " ").trim()));
      if (rows.length) blocks.push({ type: "table", rows });
      return;
    }
    if (headings[tag]) {
      flush();
      const before = context;
      context = { ...before, size: size * headings[tag] };
      children({ ...style, bold: true });
      flush();
      context = before;
      return;
    }
    if (tag === "LI") {
      flush();
      const before = context;
      const parent = node.parentElement;
      const index = parent ? [...parent.children].indexOf(node) + 1 : 1;
      context = { indent: 18 * depth, bullet: parent?.tagName === "OL" ? `${index}.` : "•" };
      children();
      flush();
      context = before;
      return;
    }
    if (tag === "UL" || tag === "OL") return flush(), children(style, depth + 1), flush();
    if (tag === "BLOCKQUOTE") {
      flush();
      const before = context;
      context = { indent: 20 };
      children({ ...style, italic: true });
      flush();
      context = before;
      return;
    }
    if (/^(P|DIV|SECTION|ARTICLE|HEADER|FOOTER|MAIN|ASIDE|NAV|FIGURE|FIGCAPTION|DT|DD)$/.test(tag)) return flush(), children(), flush();
    children({
      bold: style.bold || tag === "B" || tag === "STRONG",
      italic: style.italic || tag === "I" || tag === "EM",
      mono: style.mono || tag === "CODE" || tag === "KBD",
    });
  }
  body.childNodes.forEach((n) => walk(n, {}, 0));
  flush();
  return blocks;
}

export const textToBlocks = (text: string): Block[] =>
  text.split("\f").flatMap((page, i): Block[] => [...(i ? [{ type: "break" } as Block] : []), ...page.replace(/\r/g, "").split("\n").map((line): Block => ({ type: "text", runs: [{ text: line || " " }], gap: 0 }))]);
