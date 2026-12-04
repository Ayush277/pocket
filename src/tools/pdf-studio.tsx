"use client";

import "katex/dist/katex.min.css";
import { degrees, PDFDocument, PDFHexString, PDFName, BlendMode, rgb, LineCapStyle } from "@cantoo/pdf-lib";
import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight, Copy, FilePlus, Maximize, RotateCw, Trash2, Undo2 } from "lucide-react";
import DOMPurify from "dompurify";
import katex from "katex";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { StretchTabs } from "@/components/relic/stretch-tabs";
import { shimmerButtonVariants } from "@/components/relic/shimmer-button";
import { DropZone } from "@/components/tool/DropZone";
import { errorText, Field, Outputs } from "@/components/tool/ui";
import { baseName, download, textBlob, type Output, plural } from "@/lib/files";
import { latexToHtml, latexSample } from "@/lib/latex";
import { loadPdf, openForReading, pdfBlob, renderPage, type Reader } from "@/lib/pdf";
import { pdfColor, viewPoint, viewRect, viewSize } from "@/lib/pdf-layout";
import { remember } from "@/lib/recent";
import { usePdf } from "@/lib/use-pdf";
import { toolsIn } from "@/registry/tools";

const problem = (error: string) => error && <p role="alert" className="card p-4 text-destructive">{error}</p>;

/** Draws one page to an image, ignoring results that arrive late. */
function usePage(doc: Reader | undefined, index: number, scale: number) {
  const [view, setView] = useState<{ src: string; width: number; height: number; index: number }>();
  useEffect(() => {
    if (!doc || index >= doc.numPages) return setView(undefined);
    let live = true;
    renderPage(doc, index, scale).then(({ canvas }) => live && setView({ src: canvas.toDataURL(), width: canvas.width, height: canvas.height, index }));
    return () => void (live = false);
  }, [doc, index, scale]);
  return view;
}

function Pager({ page, count, set }: { page: number; count: number; set: (n: number) => void }) {
  return (
    <div className="flex items-center gap-2">
      <button type="button" className="btn !p-2" aria-label="Previous page" disabled={page === 0} onClick={() => set(page - 1)}><ChevronLeft className="size-4" /></button>
      <input aria-label="Page number" type="number" min={1} max={count} value={page + 1} onChange={(e) => set(Math.min(count, Math.max(1, Number(e.target.value) || 1)) - 1)} className="input !w-20 text-center" />
      <span className="text-sm text-muted-foreground">of {count}</span>
      <button type="button" className="btn !p-2" aria-label="Next page" disabled={page >= count - 1} onClick={() => set(page + 1)}><ChevronRight className="size-4" /></button>
    </div>
  );
}

export function Viewer() {
  const { doc, open, error } = usePdf("pdf-viewer");
  const [page, setPage] = useState(0);
  const [zoom, setZoom] = useState(1.2);
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<{ page: number; snippet: string }[]>();
  const texts = useRef<string[]>([]);
  const view = usePage(doc, page, zoom);

  async function search(e: React.FormEvent) {
    e.preventDefault();
    const word = query.trim().toLowerCase();
    if (!word || !doc) return setHits(undefined);
    const found = [];
    for (let i = 0; i < doc.numPages; i++) {
      texts.current[i] ??= (await (await doc.getPage(i + 1)).getTextContent()).items.map((x) => ("str" in x ? x.str + (x.hasEOL ? " " : "") : "")).join("");
      const text = texts.current[i];
      const lower = text.toLowerCase();
      for (let at = lower.indexOf(word); at >= 0 && found.length < 200; at = lower.indexOf(word, at + word.length)) found.push({ page: i, snippet: text.slice(Math.max(0, at - 30), at + word.length + 30) });
    }
    setHits(found);
    if (found.length) setPage(found[0].page);
  }

  return (
    <div className="space-y-4">
      <DropZone kinds={["pdf"]} title="Open a PDF" compact={Boolean(doc)} onPick={async ([f]) => { if (await open(f)) { texts.current = []; setPage(0); setHits(undefined); } }} />
      {problem(error)}
      {doc && (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <Pager page={page} count={doc.numPages} set={setPage} />
            <label className="flex items-center gap-2 text-sm">Zoom <input type="range" min={0.5} max={3} step={0.1} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} /></label>
            <form onSubmit={search} className="flex gap-2">
              <input aria-label="Search in document" name="search" className="input !w-44" placeholder="Search text" value={query} onChange={(e) => setQuery(e.target.value)} />
              <button className="btn">Find</button>
            </form>
          </div>
          {hits && (
            <div className="card max-h-40 overflow-auto p-2 text-sm" data-result>
              <p className="px-2 py-1 font-medium">{plural(hits.length, "match", "matches")}</p>
              {hits.map((h, i) => <button key={i} type="button" className="block w-full rounded px-2 py-1 text-left hover:bg-accent" onClick={() => setPage(h.page)}><span className="text-muted-foreground">Page {h.page + 1}:</span> …{h.snippet}…</button>)}
            </div>
          )}
          <div className="card max-h-[40rem] overflow-auto bg-muted/40 p-3">
            {view ? <img src={view.src} alt={`Page ${view.index + 1}`} className="mx-auto max-w-none shadow" /> : <div className="uv-spinner mx-auto my-16" />}
          </div>
        </>
      )}
    </div>
  );
}

export function Presentation() {
  const { doc, open, error } = usePdf("presentation-mode");
  const [page, setPage] = useState(0);
  const [started, setStarted] = useState<number>();
  const [now, setNow] = useState(0);
  const stage = useRef<HTMLDivElement>(null);
  const view = usePage(doc, page, 2);
  const go = (by: number) => doc && setPage((p) => Math.min(doc.numPages - 1, Math.max(0, p + by)));

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, []);

  const seconds = started ? Math.max(0, Math.floor((now - started) / 1000)) : 0;
  return (
    <div className="space-y-4">
      <DropZone kinds={["pdf"]} title="Open a PDF to present" compact={Boolean(doc)} onPick={async ([f]) => { if (await open(f)) { setPage(0); setStarted(undefined); } }} />
      {problem(error)}
      {doc && (
        <>
          <button type="button" data-run className={shimmerButtonVariants()} onClick={() => { setStarted(Date.now()); stage.current!.requestFullscreen?.().catch(() => {}); stage.current!.focus(); }}><Maximize className="size-4" /> Present</button>
          <div ref={stage} tabIndex={0} aria-label="Presentation. Use arrow keys or click to move." className="card relative grid aspect-video place-items-center overflow-hidden bg-black"
            onClick={() => go(1)}
            onKeyDown={(e) => {
              if (["ArrowRight", "ArrowDown", "PageDown", " ", "Enter"].includes(e.key)) { e.preventDefault(); go(1); }
              if (["ArrowLeft", "ArrowUp", "PageUp", "Backspace"].includes(e.key)) { e.preventDefault(); go(-1); }
              if (e.key === "Home") setPage(0);
              if (e.key === "End") setPage(doc.numPages - 1);
            }}
          >
            {view && <img src={view.src} alt={`Slide ${view.index + 1}`} className="max-h-full max-w-full" />}
            <span className="absolute bottom-2 right-3 rounded bg-black/60 px-2 py-1 text-xs tabular-nums text-white">{page + 1}/{doc.numPages} · {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}</span>
          </div>
          <Pager page={page} count={doc.numPages} set={setPage} />
        </>
      )}
    </div>
  );
}

type Sheet = { key: number; source: number; index: number; turn: number; thumb: string };

export function Organizer() {
  const [sources, setSources] = useState<File[]>([]);
  const [sheets, setSheets] = useState<Sheet[]>([]);
  const [result, setResult] = useState<Output>();
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const dragged = useRef<number>(undefined);
  const next = useRef(1);
  const count = useRef(0);

  const change = (list: Sheet[]) => { setSheets(list); setResult(undefined); };

  async function add(files: File[]) {
    setError("");
    setResult(undefined);
    remember(files, "page-organizer");
    for (const file of files) {
      const source = count.current;
      try {
        const { doc, close } = await openForReading(file);
        try {
          if (doc.numPages > 200) throw new Error(`${file.name} has more than 200 pages. Split it first.`);
          const list: Sheet[] = [];
          for (let i = 0; i < doc.numPages; i++) {
            setStatus(`${file.name}: page ${i + 1} of ${doc.numPages}`);
            list.push({ key: next.current++, source, index: i, turn: 0, thumb: (await renderPage(doc, i, 0.3)).canvas.toDataURL() });
          }
          count.current++;
          setSources((s) => [...s, file]);
          setSheets((s) => [...s, ...list]);
        } finally {
          await close();
        }
      } catch (e) {
        setError(errorText(e));
      }
    }
    setStatus("");
  }

  function move(from: number, to: number) {
    if (to < 0 || to >= sheets.length) return;
    const list = [...sheets];
    list.splice(to, 0, ...list.splice(from, 1));
    change(list);
  }

  async function save() {
    setError("");
    try {
      const doc = await PDFDocument.create();
      const loaded = await Promise.all(sources.map((f) => loadPdf(f)));
      for (const s of sheets) {
        if (s.source < 0) {
          doc.addPage([595.28, 841.89]);
          continue;
        }
        const [page] = await doc.copyPages(loaded[s.source], [s.index]);
        page.setRotation(degrees((page.getRotation().angle + s.turn) % 360));
        doc.addPage(page);
      }
      setResult({ name: `${baseName(sources[0]?.name ?? "pages")}-organized.pdf`, blob: await pdfBlob(doc) });
    } catch (e) {
      setError(errorText(e));
    }
  }

  const small = "btn !p-1";
  return (
    <div className="space-y-4">
      <DropZone kinds={["pdf"]} multiple title="Add one or more PDFs" compact={sheets.length > 0} onPick={add} />
      {status && <p role="status" className="text-sm text-muted-foreground">{status}</p>}
      {problem(error)}
      {sheets.length > 0 && (
        <>
          <ol className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {sheets.map((s, i) => (
              <li key={s.key} draggable onDragStart={() => (dragged.current = i)} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); if (dragged.current !== undefined) move(dragged.current, i); dragged.current = undefined; }} className="card cursor-grab p-2">
                <div className="grid h-36 place-items-center">
                  {s.thumb ? <img src={s.thumb} alt={`Page ${i + 1}`} className="max-h-28 max-w-28 border transition-transform" style={{ transform: `rotate(${s.turn}deg)` }} /> : <span className="text-sm text-muted-foreground">Blank page</span>}
                </div>
                <p className="text-center text-xs font-medium">{i + 1}</p>
                <div className="mt-1 flex justify-center gap-1">
                  <button type="button" className={small} aria-label={`Move page ${i + 1} earlier`} disabled={i === 0} onClick={() => move(i, i - 1)}><ArrowLeft className="size-3.5" /></button>
                  <button type="button" className={small} aria-label={`Rotate page ${i + 1}`} onClick={() => change(sheets.map((x, j) => (j === i ? { ...x, turn: (x.turn + 90) % 360 } : x)))}><RotateCw className="size-3.5" /></button>
                  <button type="button" className={small} aria-label={`Duplicate page ${i + 1}`} onClick={() => change(sheets.flatMap((x, j) => (j === i ? [x, { ...x, key: next.current++ }] : [x])))}><Copy className="size-3.5" /></button>
                  <button type="button" className={small} aria-label={`Delete page ${i + 1}`} onClick={() => change(sheets.filter((_, j) => j !== i))}><Trash2 className="size-3.5" /></button>
                  <button type="button" className={small} aria-label={`Move page ${i + 1} later`} disabled={i === sheets.length - 1} onClick={() => move(i, i + 1)}><ArrowRight className="size-3.5" /></button>
                </div>
              </li>
            ))}
          </ol>
          <div className="flex flex-wrap gap-3">
            <button type="button" data-run className={shimmerButtonVariants()} onClick={save}>Save PDF</button>
            <button type="button" className="btn" onClick={() => change([...sheets, { key: next.current++, source: -1, index: 0, turn: 0, thumb: "" }])}><FilePlus className="size-4" /> Add blank page</button>
          </div>
        </>
      )}
      {result && <Outputs files={[result]} />}
    </div>
  );
}

type Mark =
  | { page: number; kind: "pen"; points: [number, number][]; color: string }
  | { page: number; kind: "highlight" | "note"; x: number; y: number; w: number; h: number; color: string; text?: string };

export function Annotator() {
  const { doc, file, open, error, setError } = usePdf("annotate-pdf");
  const [page, setPage] = useState(0);
  const [tool, setTool] = useState("pen");
  const [color, setColor] = useState("#e5533d");
  const [note, setNote] = useState("Check this");
  const [marks, setMarks] = useState<Mark[]>([]);
  const [draft, setDraft] = useState<Mark>();
  const [result, setResult] = useState<Output>();
  const view = usePage(doc, page, 1.5);

  const at = (e: React.PointerEvent): [number, number] => {
    const r = e.currentTarget.getBoundingClientRect();
    return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))];
  };
  const add = (m: Mark) => { setMarks((list) => [...list, m]); setResult(undefined); };

  async function save() {
    try {
      const out = await loadPdf(file!);
      for (const m of marks) {
        const p = out.getPage(m.page);
        const { width, height } = viewSize(p);
        if (m.kind === "pen") {
          for (let i = 1; i < m.points.length; i++) {
            const [a, b] = [m.points[i - 1], m.points[i]].map(([x, y]) => viewPoint(p, x * width, (1 - y) * height));
            p.drawLine({ start: a, end: b, thickness: 2, color: pdfColor(m.color), lineCap: LineCapStyle.Round });
          }
        } else if (m.kind === "highlight") {
          p.drawRectangle({ ...viewRect(p, m.x, m.y, m.w, m.h), color: pdfColor(m.color), opacity: 0.35, blendMode: BlendMode.Multiply });
        } else {
          const r = viewRect(p, m.x, m.y, 20 / width, 20 / height);
          const annot = out.context.obj({ Type: "Annot", Subtype: "Text", Rect: [r.x, r.y, r.x + r.width, r.y + r.height], Name: "Comment", C: [1, 0.85, 0.2] });
          annot.set(PDFName.of("Contents"), PDFHexString.fromText(m.text ?? ""));
          p.node.addAnnot(out.context.register(annot));
        }
      }
      setResult({ name: `${baseName(file!.name)}-annotated.pdf`, blob: await pdfBlob(out) });
    } catch (e) {
      setError(errorText(e));
    }
  }

  const shown = [...marks, ...(draft ? [draft] : [])].filter((m) => m.page === page);
  return (
    <div className="space-y-4">
      <DropZone kinds={["pdf"]} title="Open a PDF to annotate" compact={Boolean(doc)} onPick={async ([f]) => { if (await open(f)) { setPage(0); setMarks([]); setResult(undefined); } }} />
      {problem(error)}
      {doc && (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <StretchTabs aria-label="Annotation tool" value={tool} onValueChange={setTool} items={[{ value: "pen", label: "Pen" }, { value: "highlight", label: "Highlight" }, { value: "note", label: "Note" }]} />
            <input type="color" aria-label="Colour" value={color} onChange={(e) => setColor(e.target.value)} className="input !h-10 !w-14" />
            {tool === "note" && <input aria-label="Note text" className="input !w-52" value={note} onChange={(e) => setNote(e.target.value)} />}
            <button type="button" className="btn" disabled={!marks.length} onClick={() => { setMarks(marks.slice(0, -1)); setResult(undefined); }}><Undo2 className="size-4" /> Undo</button>
            <Pager page={page} count={doc.numPages} set={setPage} />
          </div>
          {view && (
            <div data-surface className="relative mx-auto w-fit max-w-full touch-none select-none border shadow"
              onPointerDown={(e) => {
                const [x, y] = at(e);
                if (tool === "note") return add({ page, kind: "note", x, y, w: 0, h: 0, color, text: note });
                e.currentTarget.setPointerCapture(e.pointerId);
                setDraft(tool === "pen" ? { page, kind: "pen", points: [[x, y]], color } : { page, kind: "highlight", x, y, w: 0, h: 0, color });
              }}
              onPointerMove={(e) => {
                if (!draft) return;
                const [x, y] = at(e);
                setDraft(draft.kind === "pen" ? { ...draft, points: [...draft.points, [x, y]] } : { ...draft, w: x - draft.x, h: y - draft.y });
              }}
              onPointerUp={() => {
                if (!draft) return;
                if (draft.kind === "pen") draft.points.length > 1 && add(draft);
                else if (Math.abs(draft.w) > 0.005) add({ ...draft, x: Math.min(draft.x, draft.x + draft.w), y: Math.min(draft.y, draft.y + draft.h), w: Math.abs(draft.w), h: Math.abs(draft.h) });
                setDraft(undefined);
              }}
            >
              <img src={view.src} alt={`Page ${page + 1}`} className="block max-w-full" draggable={false} />
              <svg className="pointer-events-none absolute inset-0 size-full" viewBox="0 0 1 1" preserveAspectRatio="none">
                {shown.map((m, i) =>
                  m.kind === "pen" ? <polyline key={i} points={m.points.map((p) => p.join(",")).join(" ")} fill="none" stroke={m.color} strokeWidth="3" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                    : m.kind === "highlight" ? <rect key={i} x={Math.min(m.x, m.x + m.w)} y={Math.min(m.y, m.y + m.h)} width={Math.abs(m.w)} height={Math.abs(m.h)} fill={m.color} opacity={0.35} />
                      : null,
                )}
              </svg>
              {shown.map((m, i) => m.kind === "note" && <span key={i} title={m.text} className="absolute rounded border border-black bg-yellow-300 px-1 text-xs text-black" style={{ left: `${m.x * 100}%`, top: `${m.y * 100}%` }}>✎</span>)}
            </div>
          )}
          <button type="button" data-run className={shimmerButtonVariants()} disabled={!marks.length} onClick={save}>Save annotated PDF</button>
        </>
      )}
      {result && <Outputs files={[result]} />}
    </div>
  );
}

function Studio() {
  const [tab, setTab] = useState("view");
  return (
    <div className="space-y-6">
      <div className="overflow-x-auto"><StretchTabs aria-label="Studio area" value={tab} onValueChange={setTab} items={[{ value: "view", label: "View" }, { value: "organize", label: "Organize" }, { value: "annotate", label: "Annotate" }, { value: "present", label: "Present" }, { value: "all", label: "All PDF tools" }]} /></div>
      <div className={tab === "view" ? "" : "hidden"}><Viewer /></div>
      {tab === "organize" && <Organizer />}
      {tab === "annotate" && <Annotator />}
      {tab === "present" && <Presentation />}
      {tab === "all" && (
        <ul className="grid gap-2 sm:grid-cols-3">
          {toolsIn("pdf").filter((t) => t.slug !== "pdf-studio").map((t) => <li key={t.slug}><Link className="card block p-3 text-sm hover:bg-accent" href={`/tools/${t.slug}/`}>{t.name}</Link></li>)}
        </ul>
      )}
    </div>
  );
}

function Latex() {
  const [source, setSource] = useState(latexSample);
  const html = useMemo(() => DOMPurify.sanitize(latexToHtml(source, (math, display) => katex.renderToString(math, { displayMode: display, throwOnError: false, trust: false }))), [source]);
  return (
    <div className="space-y-4">
      <DropZone kinds={["text", "any"]} compact title="Open a .tex file" onPick={async ([f]) => { if (f.size < 1e6) { setSource(await f.text()); remember([f], "latex-editor"); } else alert("Files up to 1 MB can be opened."); }} />
      <div className="grid gap-3 lg:grid-cols-2">
        <Field label="LaTeX source"><textarea name="input" spellCheck={false} className="input h-[32rem] font-mono text-sm" value={source} onChange={(e) => setSource(e.target.value)} /></Field>
        <div>
          <p className="eyebrow mb-1.5">Preview</p>
          <div data-result className="print-area prose-lite h-[32rem] overflow-auto rounded-xl border bg-white p-6 text-black" dangerouslySetInnerHTML={{ __html: html }} />
        </div>
      </div>
      <div className="flex flex-wrap gap-3">
        <button type="button" className="btn btn-primary" onClick={() => window.print()}>Print or save as PDF</button>
        <button type="button" className="btn" onClick={() => download(textBlob(source), "document.tex")}>Download .tex</button>
      </div>
      <p className="text-sm text-muted-foreground">This previews math and common document commands with KaTeX. It is not a full TeX system: packages, figures and custom classes are not supported.</p>
    </div>
  );
}

export default {
  "pdf-studio": Studio,
  "pdf-viewer": Viewer,
  "presentation-mode": Presentation,
  "page-organizer": Organizer,
  "annotate-pdf": Annotator,
  "latex-editor": Latex,
};
