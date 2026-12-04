import { PDFDocument } from "@cantoo/pdf-lib";
import { encode } from "@/lib/canvas";
import { openForReading, renderPage } from "@/lib/pdf";

/** Rebuilds a document from rendered pages, which removes all text and hidden content. */
export async function rasterize(file: Blob, dpi: number, quality: number, progress: (m: string) => void, paint?: (page: number, canvas: HTMLCanvasElement) => void | Promise<void>) {
  const { doc, close } = await openForReading(file);
  try {
    const result = await PDFDocument.create();
    for (let i = 0; i < doc.numPages; i++) {
      progress(`Page ${i + 1} of ${doc.numPages}`);
      const { canvas, page } = await renderPage(doc, i, dpi / 72);
      await paint?.(i, canvas);
      const jpg = await result.embedJpg(new Uint8Array(await (await encode(canvas, "image/jpeg", quality)).arrayBuffer()));
      const size = page.getViewport({ scale: 1 });
      result.addPage([size.width, size.height]).drawImage(jpg, { x: 0, y: 0, width: size.width, height: size.height });
    }
    return result;
  } finally {
    await close();
  }
}

