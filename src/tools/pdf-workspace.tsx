"use client";

import { degrees, rgb } from "@cantoo/pdf-lib";
import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { DropZone } from "@/components/tool/DropZone";
import { SignaturePad } from "@/components/tool/SignaturePad";
import { errorText, Field, Outputs } from "@/components/tool/ui";
import { dataUrlBytes, loadImage, makeCanvas, textImage } from "@/lib/canvas";
import { baseName, type Output } from "@/lib/files";
import { loadPdf, openForReading, pdfBlob, renderPage, type Reader } from "@/lib/pdf";
import { remember } from "@/lib/recent";
import { rasterize } from "./pdf-raster";

type Mode = "edit" | "sign" | "redact";
type Kind = "text" | "image" | "highlight" | "box";
/** Positions are fractions of the page as displayed, so they survive any zoom. */
type Item = { id: number; page: number; kind: Kind; x: number; y: number; w: number; h: number; src?: string };

const slugs = { edit: "pdf-editor", sign: "sign-pdf", redact: "redact-pdf" } as const;
const textPx = 48;

export function Workspace({ mode }: { mode: Mode }) {
  const [file, setFile] = useState<File>();
  const [reader, setReader] = useState<{ doc: Reader; close: () => unknown }>();
  const [page, setPage] = useState(0);
  const [view, setView] = useState<{ src: string; w: number; h: number }>();
  const [items, setItems] = useState<Item[]>([]);
  const [tool, setTool] = useState<Kind>(mode === "redact" ? "box" : mode === "sign" ? "image" : "text");
  const [text, setText] = useState("Your text");
  const [size, setSize] = useState(16);
  const [color, setColor] = useState("#111111");
  const [stamp, setStamp] = useState("");
  const [draft, setDraft] = useState<{ x0: number; y0: number; x: number; y: number }>();
  const [result, setResult] = useState<Output>();
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const surface = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; dx: number; dy: number }>(undefined);

  useEffect(() => () => void reader?.close(), [reader]);

  useEffect(() => {
    if (!reader) return;
    let live = true;
    renderPage(reader.doc, page, 1.5)
      .then(({ canvas }) => live && setView({ src: canvas.toDataURL(), w: canvas.width / 1.5, h: canvas.height / 1.5 }))
      .catch((e) => live && setError(errorText(e)));
    return () => void (live = false);
  }, [reader, page]);

  async function open(picked: File) {
    setError("");
    setResult(undefined);
    try {
      const next = await openForReading(picked);
      setFile(picked);
      setItems([]);
      setPage(0);
      setView(undefined);
      setReader(next);
      remember([picked], slugs[mode]);
    } catch (e) {
      setError(errorText(e));
    }
  }

  const change = (next: Item[]) => {
    setItems(next);
    setResult(undefined);
  };
  const at = (e: React.PointerEvent) => {
    const r = surface.current!.getBoundingClientRect();
    return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) };
  };
  const add = (item: Omit<Item, "id" | "page">) => change([...items, { ...item, id: Date.now() + Math.random(), page }]);

  async function place(x: number, y: number) {
    if (!view) return;
    if (tool === "text") {
      if (!text.trim()) return setError("Type the text first, then click the page.");
      const image = textImage(text, textPx, color);
      const h = (image.height / textPx) * size;
      const w = (image.width / textPx) * size;
      add({ kind: "text", x, y, w: w / view.w, h: h / view.h, src: image.toDataURL() });
    }
    if (tool === "image") {
      if (!stamp) return setError(mode === "sign" ? "Make a signature first, then click the page." : "Choose an image first, then click the page.");
      const image = await loadImage(await (await fetch(stamp)).blob());
      const w = Math.min(180, view.w * 0.5);
      add({ kind: "image", x, y, w: w / view.w, h: (w * image.height) / image.width / view.h, src: stamp });
    }
    setError("");
  }

  async function pickImage(picked: File) {
    try {
      const img = await loadImage(picked);
      const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
      const { canvas, ctx } = makeCanvas(img.width * scale, img.height * scale);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      setStamp(canvas.toDataURL());
    } catch (e) {
      setError(errorText(e));
    }
  }

  async function save() {
    setError("");
    setStatus("Saving…");
    try {
      let doc;
      if (mode === "redact") {
        // Every page is flattened so no hidden copy of the covered content can remain.
        doc = await rasterize(file!, 150, 0.9, setStatus, (i, canvas) => {
          const ctx = canvas.getContext("2d")!;
          ctx.fillStyle = "#000";
          for (const it of items.filter((it) => it.page === i)) ctx.fillRect(it.x * canvas.width, it.y * canvas.height, it.w * canvas.width, it.h * canvas.height);
        });
      } else {
        doc = await loadPdf(file!);
        for (const it of items) {
          const source = await reader!.doc.getPage(it.page + 1);
          const viewport = source.getViewport({ scale: 1 });
          const target = doc.getPage(it.page);
          const [x, y] = viewport.convertToPdfPoint(it.x * viewport.width, (it.y + it.h) * viewport.height);
          const box = { x, y, width: it.w * viewport.width, height: it.h * viewport.height, rotate: degrees(source.rotate) };
          if (it.kind === "highlight") target.drawRectangle({ ...box, color: rgb(1, 0.9, 0.1), opacity: 0.4 });
          else target.drawImage(await doc.embedPng(await dataUrlBytes(it.src!)), box);
        }
      }
      setResult({ name: `${baseName(file!.name)}-${mode === "redact" ? "redacted" : mode === "sign" ? "signed" : "edited"}.pdf`, blob: await pdfBlob(doc) });
    } catch (e) {
      setError(errorText(e));
    }
    setStatus("");
  }

  const boxes = tool === "box" || tool === "highlight";
  const draftBox = draft && { x: Math.min(draft.x0, draft.x), y: Math.min(draft.y0, draft.y), w: Math.abs(draft.x - draft.x0), h: Math.abs(draft.y - draft.y0) };
  const pct = (b: { x: number; y: number; w: number; h: number }) => ({ left: `${b.x * 100}%`, top: `${b.y * 100}%`, width: `${b.w * 100}%`, height: `${b.h * 100}%` });

  return (
    <div className="space-y-4">
      <DropZone kinds={["pdf"]} title="Drop a PDF" compact={Boolean(file)} onPick={([f]) => open(f)} />
      {reader && (
        <>
          {mode === "sign" && <SignaturePad onUse={setStamp} />}
          {mode === "edit" && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Tool">
                <select name="tool" className="input" value={tool} onChange={(e) => setTool(e.target.value as Kind)}>
                  <option value="text">Add text</option>
                  <option value="image">Add image</option>
                  <option value="highlight">Highlight (drag)</option>
                </select>
              </Field>
              {tool === "text" && (
                <>
                  <Field label="Text"><textarea name="text" className="input" rows={2} value={text} onChange={(e) => setText(e.target.value)} /></Field>
                  <Field label="Font size"><input type="number" className="input" min={6} max={120} value={size} onChange={(e) => setSize(Number(e.target.value) || 16)} /></Field>
                  <Field label="Colour"><input type="color" className="input h-11" value={color} onChange={(e) => setColor(e.target.value)} /></Field>
                </>
              )}
              {tool === "image" && <DropZone kinds={["image"]} compact title={stamp ? "Image ready: click the page" : "Choose an image"} onPick={([f]) => pickImage(f)} />}
            </div>
          )}
          <p className="text-sm font-semibold">{boxes ? "Drag on the page to draw a box." : "Click the page to place it. Drag to move."}</p>
          <div className="flex items-center gap-3">
            <button type="button" className="btn" disabled={page === 0} onClick={() => { setView(undefined); setPage(page - 1); }}>Previous</button>
            <span>Page {page + 1} of {reader.doc.numPages}</span>
            <button type="button" className="btn" disabled={page + 1 >= reader.doc.numPages} onClick={() => { setView(undefined); setPage(page + 1); }}>Next</button>
          </div>
          {view ? (
            <div
              ref={surface}
              data-surface
              className="card relative mx-auto max-w-2xl touch-none select-none overflow-hidden !bg-white"
              onPointerDown={(e) => {
                const p = at(e);
                e.currentTarget.setPointerCapture(e.pointerId);
                if (boxes) setDraft({ x0: p.x, y0: p.y, ...p });
                else place(p.x, p.y);
              }}
              onPointerMove={(e) => {
                const p = at(e);
                if (draft) setDraft({ ...draft, ...p });
                const d = drag.current;
                if (d) change(items.map((it) => (it.id === d.id ? { ...it, x: p.x - d.dx, y: p.y - d.dy } : it)));
              }}
              onPointerUp={() => {
                if (draftBox && draftBox.w > 0.005 && draftBox.h > 0.005) add({ kind: tool, ...draftBox });
                setDraft(undefined);
                drag.current = undefined;
              }}
            >
              <img src={view.src} alt={`Page ${page + 1}`} className="block w-full" draggable={false} />
              {items.filter((it) => it.page === page).map((it) => (
                <div
                  key={it.id}
                  data-item
                  className={`absolute outline-dashed outline-1 outline-blue-600 ${it.kind === "box" ? "bg-black" : it.kind === "highlight" ? "bg-yellow-300/40" : "cursor-move"}`}
                  style={pct(it)}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    const p = at(e);
                    drag.current = { id: it.id, dx: p.x - it.x, dy: p.y - it.y };
                    surface.current!.setPointerCapture(e.pointerId);
                  }}
                >
                  {it.src && <img src={it.src} alt="" className="size-full" draggable={false} />}
                  <button type="button" aria-label="Remove item" className="absolute -right-0 -top-0 rounded-full bg-red-600 p-0.5 text-white" onPointerDown={(e) => e.stopPropagation()} onClick={() => change(items.filter((o) => o.id !== it.id))}><X className="size-3" /></button>
                </div>
              ))}
              {draftBox && <div className="absolute border border-blue-600 bg-blue-600/20" style={pct(draftBox)} />}
            </div>
          ) : (
            <p role="status">Rendering page…</p>
          )}
          <button type="button" data-run className="btn btn-primary" disabled={!items.length || Boolean(status)} onClick={save}>
            {mode === "redact" ? "Redact and save" : "Save PDF"}
          </button>
        </>
      )}
      {status && <p role="status">{status}</p>}
      {error && <p role="alert" className="card p-4 font-semibold text-destructive">{error}</p>}
      {result && <Outputs files={[result]} />}
      <p className="text-sm text-muted-foreground">
        {mode === "redact" ? "All pages become images, so text can no longer be selected. Check the result before sharing it." : mode === "sign" ? "This places a picture of your signature. It is not a certificate-based digital signature." : "Adds new content on top of the page. Existing text cannot be rewritten."}
      </p>
    </div>
  );
}
