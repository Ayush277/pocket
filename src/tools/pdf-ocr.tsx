"use client";

import { PDFDocument } from "@cantoo/pdf-lib";
import { X } from "lucide-react";
import { useRef, useState } from "react";
import { shimmerButtonVariants } from "@/components/relic/shimmer-button";
import { DropZone } from "@/components/tool/DropZone";
import { Busy } from "@/components/tool/Runner";
import { errorText, Field, Outputs, TextOutput } from "@/components/tool/ui";
import { encode, loadImage, makeCanvas } from "@/lib/canvas";
import { baseName, bytesBlob, textBlob, type Output } from "@/lib/files";
import { ocrWorker } from "@/lib/ocr";
import { openForReading, pdfBlob, renderPage } from "@/lib/pdf";
import { remember } from "@/lib/recent";
import { straighten, type Point } from "@/lib/warp";
import { define } from "./define";

const dpi = 200;

const tools = [
  define({
    slug: "ocr-pdf",
    files: { kinds: ["pdf"], title: "Drop a scanned PDF" },
    action: "Recognise text",
    note: "English only for now. The result is a searchable PDF plus the plain text. Check important details: recognition makes mistakes.",
    async run({ files: [file], progress }) {
      const { doc, close } = await openForReading(file);
      let page = 0;
      let worker;
      try {
        if (doc.numPages > 60) throw new Error("This tool handles up to 60 pages at a time. Split the file first.");
        worker = await ocrWorker(progress, () => `Page ${page} of ${doc.numPages}:`);
        await worker.setParameters({ user_defined_dpi: String(dpi) });
        const result = await PDFDocument.create();
        const text = [];
        for (page = 1; page <= doc.numPages; page++) {
          const { canvas } = await renderPage(doc, page - 1, dpi / 72);
          const { data } = await worker.recognize(canvas, { pdfTitle: file.name }, { text: true, pdf: true });
          const part = await PDFDocument.load(new Uint8Array(data.pdf!));
          (await result.copyPages(part, part.getPageIndices())).forEach((p) => result.addPage(p));
          text.push(data.text.trim());
        }
        const all = text.join("\n\n");
        return {
          files: [{ name: `${baseName(file.name)}-searchable.pdf`, blob: await pdfBlob(result) }, { name: `${baseName(file.name)}.txt`, blob: textBlob(all) }],
          note: `${all.split(/\s+/).filter(Boolean).length} words recognised`,
        };
      } finally {
        await worker?.terminate();
        await close();
      }
    },
  }),
  define({
    slug: "image-to-text",
    files: { kinds: ["image"], multiple: true, title: "Drop pictures containing text" },
    action: "Recognise text",
    note: "English only for now. Straight, sharp pictures work best.",
    async run({ files, progress }) {
      let i = 0;
      const worker = await ocrWorker(progress, () => `Image ${i + 1} of ${files.length}:`);
      try {
        const text = [];
        for (; i < files.length; i++) {
          const img = await loadImage(files[i]);
          const { canvas, ctx } = makeCanvas(img.width, img.height);
          ctx.drawImage(img, 0, 0);
          text.push((await worker.recognize(canvas)).data.text.trim());
        }
        const all = text.join("\n\n");
        if (!all.trim()) throw new Error("No text was recognised.");
        return { text: all, textName: "recognised.txt" };
      } finally {
        await worker.terminate();
      }
    },
  }),
];

const start: Point[] = [{ x: 0.05, y: 0.05 }, { x: 0.95, y: 0.05 }, { x: 0.95, y: 0.95 }, { x: 0.05, y: 0.95 }];
const labels = ["Top left", "Top right", "Bottom right", "Bottom left"];

function Scan() {
  const [photo, setPhoto] = useState<{ canvas: HTMLCanvasElement; src: string; name: string }>();
  const [corners, setCorners] = useState(start);
  const [look, setLook] = useState("color");
  const [pages, setPages] = useState<{ blob: Blob; src: string; width: number; height: number }[]>([]);
  const [queue, setQueue] = useState<File[]>([]);
  const [result, setResult] = useState<Output>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const held = useRef<number>(undefined);

  async function show(file: File) {
    try {
      const img = await loadImage(file);
      const scale = Math.min(1, 2800 / Math.max(img.width, img.height));
      const { canvas, ctx } = makeCanvas(img.width * scale, img.height * scale);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      setPhoto({ canvas, src: canvas.toDataURL("image/jpeg", 0.85), name: file.name });
      setCorners(start);
    } catch (e) {
      setError(errorText(e));
    }
  }

  const pick = (files: File[]) => {
    setError("");
    setResult(undefined);
    remember(files, "scan-document");
    const [first, ...rest] = files;
    setQueue(rest);
    show(first);
  };

  const move = (i: number, x: number, y: number) => setCorners((list) => list.map((p, j) => (j === i ? { x: Math.min(1, Math.max(0, x)), y: Math.min(1, Math.max(0, y)) } : p)));

  async function add() {
    setBusy(true);
    setError("");
    try {
      const source = photo!.canvas.getContext("2d")!.getImageData(0, 0, photo!.canvas.width, photo!.canvas.height);
      const flat = straighten(source, corners.map((p) => ({ x: p.x * source.width, y: p.y * source.height })));
      if (look !== "color") {
        let mean = 0;
        for (let i = 0; i < flat.data.length; i += 4) mean += flat.data[i] * 0.3 + flat.data[i + 1] * 0.59 + flat.data[i + 2] * 0.11;
        mean /= flat.data.length / 4;
        for (let i = 0; i < flat.data.length; i += 4) {
          const grey = flat.data[i] * 0.3 + flat.data[i + 1] * 0.59 + flat.data[i + 2] * 0.11;
          const v = look === "bw" ? (grey > mean * 0.85 ? 255 : 0) : grey;
          flat.data.set([v, v, v], i);
        }
      }
      const { canvas, ctx } = makeCanvas(flat.width, flat.height);
      ctx.putImageData(flat, 0, 0);
      const blob = await encode(canvas, "image/jpeg", 0.88);
      setPages((list) => [...list, { blob, src: canvas.toDataURL("image/jpeg", 0.5), width: canvas.width, height: canvas.height }]);
      setResult(undefined);
      const [next, ...rest] = queue;
      setQueue(rest);
      if (next) await show(next);
      else setPhoto(undefined);
    } catch (e) {
      setError(errorText(e));
    }
    setBusy(false);
  }

  async function save() {
    const doc = await PDFDocument.create();
    for (const p of pages) {
      const image = await doc.embedJpg(new Uint8Array(await p.blob.arrayBuffer()));
      const scale = Math.min(595.28 / Math.min(p.width, p.height), 841.89 / Math.max(p.width, p.height));
      doc.addPage([p.width * scale, p.height * scale]).drawImage(image, { x: 0, y: 0, width: p.width * scale, height: p.height * scale });
    }
    setResult({ name: "scan.pdf", blob: bytesBlob(await doc.save(), "application/pdf") });
  }

  return (
    <div className="space-y-5">
      <DropZone kinds={["image"]} multiple title="Add photos of pages" hint="On a phone, choosing a file lets you use the camera." compact={Boolean(photo) || pages.length > 0} onPick={pick} />
      {photo && (
        <>
          <p className="text-sm text-muted-foreground">Drag the four dots to the corners of the page. Arrow keys nudge a selected dot.</p>
          <div ref={box} className="relative mx-auto w-fit max-w-full touch-none select-none"
            onPointerMove={(e) => {
              if (held.current === undefined) return;
              const r = box.current!.getBoundingClientRect();
              move(held.current, (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
            }}
            onPointerUp={() => (held.current = undefined)}
          >
            <img src={photo.src} alt={photo.name} className="max-h-[32rem] max-w-full" draggable={false} />
            <svg className="pointer-events-none absolute inset-0 size-full" viewBox="0 0 1 1" preserveAspectRatio="none">
              <polygon points={corners.map((p) => `${p.x},${p.y}`).join(" ")} fill="rgb(229 83 61 / 0.15)" stroke="#e5533d" strokeWidth="2" vectorEffect="non-scaling-stroke" />
            </svg>
            {corners.map((p, i) => (
              <button key={i} type="button" aria-label={`${labels[i]} corner`} className="absolute size-7 -translate-x-1/2 -translate-y-1/2 cursor-grab rounded-full border-2 border-white bg-brand shadow" style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%` }}
                onPointerDown={(e) => { held.current = i; box.current!.setPointerCapture(e.pointerId); }}
                onKeyDown={(e) => {
                  const step = ({ ArrowLeft: [-0.005, 0], ArrowRight: [0.005, 0], ArrowUp: [0, -0.005], ArrowDown: [0, 0.005] } as Record<string, number[]>)[e.key];
                  if (step) { e.preventDefault(); move(i, p.x + step[0], p.y + step[1]); }
                }}
              />
            ))}
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <Field label="Look">
              <select name="look" className="input" value={look} onChange={(e) => setLook(e.target.value)}>
                <option value="color">Colour</option>
                <option value="grey">Greyscale</option>
                <option value="bw">Black and white</option>
              </select>
            </Field>
            <button type="button" data-run className={shimmerButtonVariants()} disabled={busy} onClick={add}>Straighten and add page</button>
          </div>
        </>
      )}
      {busy && <Busy status="Straightening" />}
      {pages.length > 0 && (
        <>
          <ol className="flex flex-wrap gap-3">
            {pages.map((p, i) => (
              <li key={p.src} className="card relative p-2">
                <img src={p.src} alt={`Scanned page ${i + 1}`} className="h-36" />
                <button type="button" aria-label={`Remove page ${i + 1}`} className="btn absolute -right-2 -top-2 !rounded-full !p-1" onClick={() => { setPages(pages.filter((_, j) => j !== i)); setResult(undefined); }}><X className="size-3" /></button>
              </li>
            ))}
          </ol>
          <button type="button" className="btn btn-primary" onClick={save}>Save {pages.length} {pages.length === 1 ? "page" : "pages"} as PDF</button>
        </>
      )}
      {error && <p role="alert" className="card p-4 text-destructive">{error}</p>}
      {result && <Outputs files={[result]} />}
    </div>
  );
}

export default { ...Object.fromEntries(tools), "scan-document": Scan };
