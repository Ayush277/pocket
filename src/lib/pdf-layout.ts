import { degrees, PDFDocument, PDFFont, PDFPage, rgb, StandardFonts, type PDFEmbeddedPage } from "@cantoo/pdf-lib";
import { dataUrlBytes, textImage } from "./canvas";
import { parseHex } from "./color";

export const papers = { a3: [841.89, 1190.55], a4: [595.28, 841.89], a5: [419.53, 595.28], letter: [612, 792], legal: [612, 1008] } as const;
export const paperOptions: [string, string][] = [["a4", "A4"], ["letter", "Letter"], ["a3", "A3"], ["a5", "A5"], ["legal", "Legal"]];
export type Paper = keyof typeof papers;

export const turnOf = (page: PDFPage) => ((page.getRotation().angle % 360) + 360) % 360;

/** The page size as a reader sees it, after rotation. */
export function viewSize(page: PDFPage) {
  const box = page.getCropBox();
  return turnOf(page) % 180 ? { width: box.height, height: box.width } : { width: box.width, height: box.height };
}

/** A rectangle given in fractions of the visible page (origin top left), in page coordinates. */
export function viewRect(page: PDFPage, fx: number, fy: number, fw: number, fh: number) {
  const b = page.getCropBox();
  switch (turnOf(page)) {
    case 90: return { x: b.x + fy * b.width, y: b.y + fx * b.height, width: fh * b.width, height: fw * b.height };
    case 180: return { x: b.x + (1 - fx - fw) * b.width, y: b.y + fy * b.height, width: fw * b.width, height: fh * b.height };
    case 270: return { x: b.x + (1 - fy - fh) * b.width, y: b.y + (1 - fx - fw) * b.height, width: fh * b.width, height: fw * b.height };
    default: return { x: b.x + fx * b.width, y: b.y + (1 - fy - fh) * b.height, width: fw * b.width, height: fh * b.height };
  }
}

/** Maps a point measured from the bottom left of the visible page, and the angle needed to draw upright there. */
export function viewPoint(page: PDFPage, vx: number, vy: number) {
  const b = page.getCropBox();
  const a = turnOf(page);
  const [x, y] = a === 90 ? [b.width - vy, vx] : a === 180 ? [b.width - vx, b.height - vy] : a === 270 ? [vy, b.height - vx] : [vx, vy];
  return { x: b.x + x, y: b.y + y, rotate: degrees(a) };
}

export type Placed = { width: number; height: number; draw: (to: PDFPage, x: number, y: number, width: number, height: number) => void };

/** Embeds pages so they can be drawn upright anywhere. Links and form fields are not carried over. */
export async function embedUpright(target: PDFDocument, pages: PDFPage[]): Promise<Placed[]> {
  const withContent = pages.filter((p) => p.node.Contents());
  const embedded = withContent.length
    ? await target.embedPages(withContent, withContent.map((p) => {
        const b = p.getCropBox();
        return { left: b.x, bottom: b.y, right: b.x + b.width, top: b.y + b.height };
      }))
    : [];
  const found = new Map<PDFPage, PDFEmbeddedPage>(withContent.map((p, i) => [p, embedded[i]]));
  return pages.map((p) => {
    const turn = turnOf(p);
    return {
      ...viewSize(p),
      draw(to, x, y, width, height) {
        const page = found.get(p);
        if (!page) return;
        const side = turn % 180 !== 0;
        to.drawPage(page, {
          x: x + (turn === 180 || turn === 270 ? width : 0),
          y: y + (turn === 90 || turn === 180 ? height : 0),
          width: side ? height : width,
          height: side ? width : height,
          rotate: degrees((360 - turn) % 360),
        });
      },
    };
  });
}

/** Draws a page inside a box, keeping its shape. */
export function drawFitted(to: PDFPage, item: Placed, x: number, y: number, width: number, height: number) {
  const scale = Math.min(width / item.width, height / item.height);
  const w = item.width * scale;
  const h = item.height * scale;
  item.draw(to, x + (width - w) / 2, y + (height - h) / 2, w, h);
}

export const positions: [string, string][] = [["bl", "Bottom left"], ["bc", "Bottom centre"], ["br", "Bottom right"], ["tl", "Top left"], ["tc", "Top centre"], ["tr", "Top right"]];

export const pdfColor = (hex: string) => {
  const [r, g, b] = parseHex(hex) ?? [0, 0, 0];
  return rgb(r / 255, g / 255, b / 255);
};

export const canEncode = (font: PDFFont, text: string) => {
  const set = new Set(font.getCharacterSet());
  return [...text].every((c) => set.has(c.codePointAt(0)!));
};

/** Stamps one line of text at a named position. Text the built-in font lacks is drawn as a picture. */
export async function stamper(doc: PDFDocument) {
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const images = new Map<string, Awaited<ReturnType<PDFDocument["embedPng"]>>>();
  return async (page: PDFPage, text: string, position: string, size = 11, color = "#000000", inset = 24) => {
    if (!text) return;
    const plain = canEncode(font, text);
    let image = images.get(text + color);
    if (!plain && !image) images.set(text + color, (image = await doc.embedPng(await dataUrlBytes(textImage(text, size * 4, color).toDataURL()))));
    const textWidth = plain ? font.widthOfTextAtSize(text, size) : (image!.width / image!.height) * size * 1.3;
    const { width, height } = viewSize(page);
    const [vertical, horizontal] = position;
    const vx = horizontal === "l" ? inset + 4 : horizontal === "r" ? width - inset - 4 - textWidth : (width - textWidth) / 2;
    const vy = vertical === "b" ? inset : height - inset - size;
    const at = viewPoint(page, vx, vy);
    if (plain) page.drawText(text, { ...at, size, font, color: pdfColor(color) });
    else page.drawImage(image!, { ...at, width: textWidth, height: size * 1.3 });
  };
}
