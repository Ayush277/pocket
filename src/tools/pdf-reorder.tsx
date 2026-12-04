"use client";

import { ArrowLeft, ArrowRight } from "lucide-react";
import { useRef, useState } from "react";
import { DropZone } from "@/components/tool/DropZone";
import { errorText, Outputs } from "@/components/tool/ui";
import { baseName, type Output } from "@/lib/files";
import { copyOf, loadPdf, openForReading, pdfBlob, renderPage } from "@/lib/pdf";
import { remember } from "@/lib/recent";

const maxPages = 200;

export function Reorder() {
  const [file, setFile] = useState<File>();
  const [pages, setPages] = useState<{ index: number; thumb: string }[]>([]);
  const [result, setResult] = useState<Output>();
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const dragged = useRef<number | null>(null);
  const job = useRef(0);

  async function open(picked: File) {
    const id = ++job.current;
    setFile(picked);
    setPages([]);
    setResult(undefined);
    setError("");
    remember([picked], "reorder-pages");
    try {
      const { doc, close } = await openForReading(picked);
      try {
        if (doc.numPages > maxPages) throw new Error(`This tool handles up to ${maxPages} pages. Split the file first.`);
        const list = [];
        for (let i = 0; i < doc.numPages; i++) {
          setStatus(`Preparing page ${i + 1} of ${doc.numPages}`);
          list.push({ index: i, thumb: (await renderPage(doc, i, 0.25)).canvas.toDataURL() });
        }
        if (id === job.current) setPages(list);
      } finally {
        await close();
      }
    } catch (e) {
      if (id === job.current) setError(errorText(e));
    }
    setStatus("");
  }

  function move(from: number, to: number) {
    if (to < 0 || to >= pages.length) return;
    const next = [...pages];
    next.splice(to, 0, ...next.splice(from, 1));
    setPages(next);
    setResult(undefined);
  }

  async function save() {
    try {
      const doc = await copyOf(await loadPdf(file!), pages.map((p) => p.index));
      setResult({ name: `${baseName(file!.name)}-reordered.pdf`, blob: await pdfBlob(doc) });
    } catch (e) {
      setError(errorText(e));
    }
  }

  return (
    <div className="space-y-4">
      <DropZone kinds={["pdf"]} title="Drop a PDF" compact={Boolean(file)} onPick={([f]) => open(f)} />
      {status && <p role="status">{status}</p>}
      <ol className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {pages.map((p, i) => (
          <li key={p.index} draggable onDragStart={() => (dragged.current = i)} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); if (dragged.current !== null) move(dragged.current, i); dragged.current = null; }} className="card cursor-grab p-2 text-center">
            <img src={p.thumb} alt={`Page ${p.index + 1}`} className="mx-auto h-32 object-contain" />
            <div className="mt-2 flex items-center justify-between">
              <button type="button" className="btn !p-1" aria-label={`Move page ${p.index + 1} earlier`} disabled={i === 0} onClick={() => move(i, i - 1)}><ArrowLeft className="size-4" /></button>
              <span className="text-sm font-bold">{p.index + 1}</span>
              <button type="button" className="btn !p-1" aria-label={`Move page ${p.index + 1} later`} disabled={i === pages.length - 1} onClick={() => move(i, i + 1)}><ArrowRight className="size-4" /></button>
            </div>
          </li>
        ))}
      </ol>
      {pages.length > 0 && <button type="button" data-run className="btn btn-primary" onClick={save}>Save new order</button>}
      {error && <p role="alert" className="card p-4 font-semibold text-destructive">{error}</p>}
      {result && <Outputs files={[result]} />}
    </div>
  );
}
