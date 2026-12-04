"use client";

import { Download, Undo2, Trash2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { PerforationProgress } from "@/components/relic/perforation-progress";
import { shimmerButtonVariants } from "@/components/relic/shimmer-button";
import { DropZone } from "@/components/tool/DropZone";
import { PeerPair } from "@/components/tool/PeerPair";
import { Busy } from "@/components/tool/Runner";
import { errorText, Field, Outputs } from "@/components/tool/ui";
import { loadImage, makeCanvas } from "@/lib/canvas";
import { baseName, download, formatBytes, textBlob, type Output } from "@/lib/files";
import { openForReading, renderPage } from "@/lib/pdf";
import { remember } from "@/lib/recent";
import { reviewPage } from "@/lib/review";
import { loadSecret, saveSecret, secrets } from "@/lib/vault";

const CHUNK = 16 * 1024;
const MAX = 1024 * 1024 * 1024;

function FileShare() {
  const [channel, setChannel] = useState<RTCDataChannel>();
  const [files, setFiles] = useState<File[]>([]);
  const [received, setReceived] = useState<Output[]>([]);
  const [progress, setProgress] = useState<{ name: string; percent: number }>();
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!channel) return;
    let current: { name: string; type: string; size: number; parts: ArrayBuffer[]; got: number } | undefined;
    const message = ({ data }: MessageEvent) => {
      if (typeof data === "string") {
        try {
          const info = JSON.parse(data);
          const size = Number(info.size);
          if (!(size >= 0 && size <= MAX)) throw new Error("size");
          current = { name: String(info.name).replace(/[/\\]/g, "_").slice(0, 200) || "file", type: String(info.type), size, parts: [], got: 0 };
        } catch {
          return setError("The other side sent something unexpected.");
        }
      } else if (current) {
        current.parts.push(data);
        current.got += data.byteLength;
        if (current.got > current.size) return void ((current = undefined), setError("The other side sent more than it announced."));
        setProgress({ name: `Receiving ${current.name}`, percent: current.size ? (current.got / current.size) * 100 : 100 });
      }
      if (current && current.got === current.size) {
        const done = { name: current.name, blob: new Blob(current.parts, { type: "application/octet-stream" }) };
        setReceived((list) => [...list, done]);
        setProgress(undefined);
        current = undefined;
      }
    };
    channel.addEventListener("message", message);
    return () => channel.removeEventListener("message", message);
  }, [channel]);

  async function send() {
    setError("");
    setSending(true);
    try {
      const c = channel!;
      c.bufferedAmountLowThreshold = 1024 * 1024;
      for (const file of files) {
        if (file.size > MAX) throw new Error(`${file.name} is larger than 1 GB.`);
        c.send(JSON.stringify({ name: file.name, type: file.type, size: file.size }));
        for (let at = 0; at < file.size; at += CHUNK) {
          if (c.readyState !== "open") throw new Error("The connection closed during the transfer.");
          if (c.bufferedAmount > 4 * 1024 * 1024) await new Promise((r) => c.addEventListener("bufferedamountlow", r, { once: true }));
          c.send(await file.slice(at, at + CHUNK).arrayBuffer());
          if ((at / CHUNK) % 32 === 0) setProgress({ name: `Sending ${file.name}`, percent: (at / file.size) * 100 });
        }
      }
      setFiles([]);
    } catch (e) {
      setError(errorText(e));
    }
    setProgress(undefined);
    setSending(false);
  }

  return (
    <div className="space-y-5">
      <PeerPair onChannel={setChannel} />
      <DropZone kinds={["any"]} multiple title="Choose files to send" compact onPick={(list) => setFiles((old) => [...old, ...list])} />
      {files.length > 0 && <ul className="space-y-1 text-sm">{files.map((f, i) => <li key={i} className="card flex justify-between p-2"><span className="truncate">{f.name}</span><span className="text-muted-foreground">{formatBytes(f.size)}</span></li>)}</ul>}
      <button type="button" data-run className={shimmerButtonVariants()} disabled={!channel || !files.length || sending} onClick={send}>Send {files.length || ""} {files.length === 1 ? "file" : "files"}</button>
      {progress && <PerforationProgress value={progress.percent} label={progress.name} showValue />}
      {error && <p role="alert" className="card p-4 text-destructive">{error}</p>}
      {received.length > 0 && <Outputs files={received} note="Received. Open files only from people you trust." />}
      <p className="text-sm text-muted-foreground">Files travel directly between the two browsers, encrypted by WebRTC. Both pages must stay open.</p>
    </div>
  );
}

type Stroke = { id: string; color: string; width: number; points: [number, number][] };
const W = 1600;
const H = 1000;
const storageKey = secrets.whiteboard;

/** Accepts only well formed strokes from the other side. */
const valid = (s: any): s is Stroke => s && typeof s.id === "string" && /^#[0-9a-f]{6}$/i.test(s.color) && s.width > 0 && s.width < 100 && Array.isArray(s.points) && s.points.length < 5000 && s.points.every((p: any) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite));

function Whiteboard() {
  const [channel, setChannel] = useState<RTCDataChannel>();
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [color, setColor] = useState("#e5533d");
  const [width, setWidth] = useState(5);
  const [loaded, setLoaded] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const draft = useRef<Stroke>(undefined);
  const mine = useRef<string[]>([]);
  const latest = useRef<Stroke[]>([]);
  latest.current = strokes;

  const paint = useCallback((list: Stroke[]) => {
    const ctx = canvas.current!.getContext("2d")!;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, W, H);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const s of [...list, ...(draft.current ? [draft.current] : [])]) {
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.width;
      ctx.beginPath();
      s.points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      if (s.points.length === 1) ctx.lineTo(s.points[0][0] + 0.1, s.points[0][1]);
      ctx.stroke();
    }
  }, []);

  useEffect(() => {
    loadSecret<Stroke[]>(storageKey).then((saved) => {
      // Strokes drawn or received while the saved board was being decrypted stay on top of it.
      if (Array.isArray(saved)) setStrokes((now) => [...saved.filter(valid).filter((s) => !now.some((n) => n.id === s.id)), ...now]);
      setLoaded(true);
    });
  }, []);
  useEffect(() => {
    paint(strokes);
    if (!loaded) return;
    saveSecret(storageKey, strokes).catch(() => {});
  }, [strokes, loaded, paint]);

  const send = (message: unknown) => {
    if (channel?.readyState === "open") channel.send(JSON.stringify(message));
  };

  useEffect(() => {
    if (!channel) return;
    const add = (list: Stroke[]) => setStrokes((old) => [...old, ...list.filter((s) => valid(s) && !old.some((o) => o.id === s.id))]);
    const message = ({ data }: MessageEvent) => {
      try {
        const m = JSON.parse(data);
        if (m.type === "add") add([m.stroke]);
        if (m.type === "remove") setStrokes((old) => old.filter((s) => s.id !== m.id));
        if (m.type === "clear") setStrokes([]);
      } catch {}
    };
    channel.addEventListener("message", message);
    for (const stroke of latest.current) channel.send(JSON.stringify({ type: "add", stroke }));
    return () => channel.removeEventListener("message", message);
  }, [channel]);

  const at = (e: React.PointerEvent): [number, number] => {
    const r = e.currentTarget.getBoundingClientRect();
    return [Math.round(((e.clientX - r.left) / r.width) * W), Math.round(((e.clientY - r.top) / r.height) * H)];
  };
  const finish = () => {
    const s = draft.current;
    if (!s) return;
    draft.current = undefined;
    mine.current.push(s.id);
    setStrokes((old) => [...old, s]);
    send({ type: "add", stroke: s });
  };

  return (
    <div className="space-y-4">
      <PeerPair onChannel={setChannel} />
      <div className="flex flex-wrap items-center gap-3">
        <input type="color" aria-label="Pen colour" className="input !h-10 !w-14" value={color} onChange={(e) => setColor(e.target.value)} />
        <label className="flex items-center gap-2 text-sm">Width <input type="range" min={2} max={40} value={width} onChange={(e) => setWidth(Number(e.target.value))} /></label>
        <button type="button" className="btn" onClick={() => setColor("#ffffff")}>Eraser</button>
        <button type="button" className="btn" disabled={!strokes.some((s) => mine.current.includes(s.id))} onClick={() => { const id = mine.current.pop(); setStrokes((old) => old.filter((s) => s.id !== id)); send({ type: "remove", id }); }}><Undo2 className="size-4" /> Undo</button>
        <button type="button" className="btn" disabled={!strokes.length} onClick={() => { if (confirm("Clear the board for everyone connected?")) { setStrokes([]); send({ type: "clear" }); } }}><Trash2 className="size-4" /> Clear</button>
        <button type="button" data-run className="btn btn-primary" onClick={() => canvas.current!.toBlob((b) => b && download(b, "whiteboard.png"))}><Download className="size-4" /> PNG</button>
      </div>
      <canvas ref={canvas} width={W} height={H} data-surface aria-label="Whiteboard" className="card w-full touch-none bg-white"
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); draft.current = { id: crypto.randomUUID(), color, width, points: [at(e)] }; paint(strokes); }}
        onPointerMove={(e) => { if (!draft.current) return; draft.current.points.push(at(e)); if (draft.current.points.length > 1500) finish(); paint(latest.current); }}
        onPointerUp={finish}
        onPointerCancel={finish} />
      <p className="text-sm text-muted-foreground">The board is saved, encrypted, in this browser. Connect to draw together.</p>
    </div>
  );
}

function Review() {
  const [title, setTitle] = useState("Please review");
  const [pages, setPages] = useState<string[]>([]);
  const [name, setName] = useState("review");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [result, setResult] = useState<Output>();

  async function add(files: File[]) {
    setError("");
    setResult(undefined);
    remember(files, "share-for-review");
    try {
      const list: string[] = [];
      for (const file of files) {
        if (file.type === "application/pdf" || /\.pdf$/i.test(file.name)) {
          const { doc, close } = await openForReading(file);
          try {
            if (doc.numPages > 60) throw new Error("Up to 60 pages can be shared at once.");
            for (let i = 0; i < doc.numPages; i++) {
              setStatus(`Page ${i + 1} of ${doc.numPages}`);
              list.push((await renderPage(doc, i, 1.4)).canvas.toDataURL("image/jpeg", 0.82));
            }
          } finally {
            await close();
          }
        } else {
          const img = await loadImage(file);
          const s = Math.min(1, 1800 / Math.max(img.width, img.height));
          const { canvas, ctx } = makeCanvas(img.width * s, img.height * s);
          ctx.fillStyle = "#fff";
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          list.push(canvas.toDataURL("image/jpeg", 0.85));
        }
      }
      setName(baseName(files[0].name));
      setPages((p) => [...p, ...list]);
    } catch (e) {
      setError(errorText(e));
    }
    setStatus("");
  }

  return (
    <div className="space-y-5">
      <DropZone kinds={["pdf", "image"]} multiple title="Add a PDF or pictures to be reviewed" compact={pages.length > 0} onPick={add} />
      {status && <Busy status={status} />}
      {pages.length > 0 && (
        <>
          <Field label="Title"><input name="title" className="input" value={title} onChange={(e) => { setTitle(e.target.value); setResult(undefined); }} /></Field>
          <ul className="flex flex-wrap gap-2">{pages.map((p, i) => <li key={i} className="card p-1"><img src={p} alt={`Page ${i + 1}`} className="h-28" /></li>)}</ul>
          <div className="flex gap-3">
            <button type="button" data-run className={shimmerButtonVariants()} onClick={() => setResult({ name: `${name}-review.html`, blob: textBlob(reviewPage(title, pages), "text/html") })}>Create review file</button>
            <button type="button" className="btn" onClick={() => { setPages([]); setResult(undefined); }}>Start over</button>
          </div>
        </>
      )}
      {error && <p role="alert" className="card p-4 text-destructive">{error}</p>}
      {result && <Outputs files={[result]} note="Send this file. Reviewers open it in any browser, click to pin comments, then save a copy and send it back." />}
    </div>
  );
}

export default { "p2p-file-share": FileShare, whiteboard: Whiteboard, "share-for-review": Review };
