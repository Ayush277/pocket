import { PDFDocument } from "@cantoo/pdf-lib";
import { bytesBlob } from "./files";
import { asset } from "./site";

export async function loadPdf(file: File, password?: string) {
  try {
    return await PDFDocument.load(await file.arrayBuffer(), password === undefined ? {} : { password });
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    if (/encrypt|password/i.test(message)) {
      throw new Error(password === undefined ? `${file.name} is protected. Use Unlock PDF first.` : "That password did not open the file.");
    }
    throw new Error(`${file.name} could not be read as a PDF. It may be damaged.`);
  }
}

export const pdfBlob = async (doc: PDFDocument) => bytesBlob(await doc.save(), "application/pdf");

/** "1-3, 5, 8-" style ranges, as groups of zero-based page indexes. */
export function parseRanges(input: string, count: number): number[][] {
  const parts = input.split(",").map((p) => p.trim()).filter(Boolean);
  if (!parts.length) throw new Error("Enter page numbers, for example 1-3, 5.");
  return parts.map((part) => {
    const m = /^(\d*)\s*(-)?\s*(\d*)$/.exec(part);
    if (!m || (!m[1] && !m[3])) throw new Error(`"${part}" is not a page number or range.`);
    const start = m[1] ? Number(m[1]) : 1;
    const end = m[2] ? (m[3] ? Number(m[3]) : count) : start;
    if (start < 1 || end > count || start > end) throw new Error(`"${part}" is outside pages 1-${count}.`);
    return Array.from({ length: end - start + 1 }, (_, i) => start - 1 + i);
  });
}

export const pickPages = (input: string, count: number) => [...new Set(parseRanges(input, count).flat())];

export async function copyOf(source: PDFDocument, indexes: number[]) {
  const doc = await PDFDocument.create();
  (await doc.copyPages(source, indexes)).forEach((p) => doc.addPage(p));
  // The copy keeps the original's name and author.
  try {
    const [title, author, subject, keywords] = [source.getTitle(), source.getAuthor(), source.getSubject(), source.getKeywords()];
    if (title) doc.setTitle(title);
    if (author) doc.setAuthor(author);
    if (subject) doc.setSubject(subject);
    if (keywords) doc.setKeywords([keywords]);
  } catch {
    // Badly formed document details are not worth failing the whole job for.
  }
  return doc;
}

async function pdfjs() {
  const lib = await import("pdfjs-dist/legacy/build/pdf.mjs");
  lib.GlobalWorkerOptions.workerSrc = asset("/pdfjs/pdf.worker.min.mjs");
  return lib;
}

/** Opens a document for rendering or text extraction. Call close() when finished. */
export async function openForReading(file: Blob) {
  const lib = await pdfjs();
  const task = lib.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    cMapUrl: asset("/pdfjs/cmaps/"),
    cMapPacked: true,
    standardFontDataUrl: asset("/pdfjs/standard_fonts/"),
    wasmUrl: asset("/pdfjs/wasm/"),
  });
  try {
    const doc = await task.promise;
    return { doc, close: () => task.destroy() };
  } catch (e) {
    await task.destroy();
    if (e instanceof Error && e.name === "PasswordException") throw new Error("This PDF is protected. Use Unlock PDF first.");
    throw new Error("This file could not be read as a PDF.");
  }
}

export type Reader = Awaited<ReturnType<typeof openForReading>>["doc"];

export async function renderPage(doc: Reader, index: number, scale: number) {
  const page = await doc.getPage(index + 1);
  let viewport = page.getViewport({ scale });
  // Browsers refuse very large canvases, so cap the pixel count.
  const pixels = viewport.width * viewport.height;
  if (pixels > 16_000_000) viewport = page.getViewport({ scale: scale * Math.sqrt(16_000_000 / pixels) });
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  await page.render({ canvas, viewport, background: "#ffffff" }).promise;
  return { canvas, viewport, page };
}
