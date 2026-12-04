"use client";

import { useRef, useState } from "react";
import { DropZone } from "@/components/tool/DropZone";
import { errorText, Field, Outputs, useObjectUrl } from "@/components/tool/ui";
import { encode, loadImage, makeCanvas } from "@/lib/canvas";
import { baseName, type Output } from "@/lib/files";
import { remember } from "@/lib/recent";
import { keepType } from "./image-shared";

type Box = { x: number; y: number; w: number; h: number };

export function Cropper() {
  const [file, setFile] = useState<File>();
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [box, setBox] = useState<Box>({ x: 0, y: 0, w: 1, h: 1 });
  const [ratio, setRatio] = useState(0);
  const [result, setResult] = useState<Output>();
  const [error, setError] = useState("");
  const start = useRef<{ x: number; y: number }>(undefined);
  const url = useObjectUrl(file);

  const change = (b: Box) => {
    setBox(b);
    setResult(undefined);
  };
  const preset = (r: number) => {
    setRatio(r);
    if (!r) return change({ x: 0, y: 0, w: 1, h: 1 });
    const rel = (r * size.h) / size.w;
    const w = Math.min(1, rel);
    const h = w / rel;
    change({ x: (1 - w) / 2, y: (1 - h) / 2, w, h });
  };
  const at = (e: React.PointerEvent) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) };
  };

  async function save() {
    try {
      const img = await loadImage(file!);
      const { canvas, ctx } = makeCanvas(box.w * img.width, box.h * img.height);
      ctx.drawImage(img, box.x * img.width, box.y * img.height, box.w * img.width, box.h * img.height, 0, 0, canvas.width, canvas.height);
      const type = keepType(file!);
      setResult({ name: `${baseName(file!.name)}-cropped.${type.split("/")[1].replace("jpeg", "jpg")}`, blob: await encode(canvas, type, 0.95) });
    } catch (e) {
      setError(errorText(e));
    }
  }

  const px = (k: keyof Box) => Math.round(box[k] * (k === "x" || k === "w" ? size.w : size.h));
  const setPx = (k: keyof Box, v: number) => {
    const max = k === "x" || k === "w" ? size.w : size.h;
    const next = { ...box, [k]: Math.min(1, Math.max(0, v / max)) };
    next.w = Math.min(next.w, 1 - next.x);
    next.h = Math.min(next.h, 1 - next.y);
    change(next);
  };

  return (
    <div className="space-y-4">
      <DropZone kinds={["image"]} title="Drop an image" compact={Boolean(file)} onPick={([f]) => { setFile(f); setSize({ w: 0, h: 0 }); setError(""); setResult(undefined); remember([f], "image-cropper"); }} />
      {url && (
        <>
          <div
            data-surface
            className="relative mx-auto w-fit touch-none select-none overflow-hidden"
            onPointerDown={(e) => { start.current = at(e); e.currentTarget.setPointerCapture(e.pointerId); }}
            onPointerMove={(e) => {
              if (!start.current) return;
              const p = at(e);
              const s = start.current;
              let w = Math.abs(p.x - s.x);
              let h = ratio ? (w * size.w) / ratio / size.h : Math.abs(p.y - s.y);
              const room = p.y < s.y ? s.y : 1 - s.y;
              if (ratio && h > room) { w *= room / h; h = room; }
              if (w > 0.01 && h > 0.01) change({ x: p.x < s.x ? s.x - w : s.x, y: p.y < s.y ? s.y - h : s.y, w, h });
            }}
            onPointerUp={() => (start.current = undefined)}
          >
            <img src={url} alt="To crop" draggable={false} className="max-h-[60vh] max-w-full" onLoad={(e) => { setSize({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight }); setBox({ x: 0, y: 0, w: 1, h: 1 }); setRatio(0); }} onError={() => setError("This image could not be displayed.")} />
            <div className="pointer-events-none absolute border border-white shadow-[0_0_0_9999px_rgba(0,0,0,.55)]" style={{ left: `${box.x * 100}%`, top: `${box.y * 100}%`, width: `${box.w * 100}%`, height: `${box.h * 100}%` }} />
          </div>
          <div className="flex flex-wrap gap-2">
            {([["Free", 0], ["1:1", 1], ["4:5", 0.8], ["3:2", 1.5], ["16:9", 16 / 9], ["9:16", 9 / 16]] as const).map(([n, r]) => (
              <button key={n} type="button" aria-pressed={ratio === r} className={`btn ${ratio === r ? "btn-primary" : ""}`} onClick={() => preset(r)}>{n}</button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {(["x", "y", "w", "h"] as const).map((k) => (
              <Field key={k} label={{ x: "Left", y: "Top", w: "Width", h: "Height" }[k]}><input type="number" className="input" value={px(k)} onChange={(e) => { setRatio(0); setPx(k, Number(e.target.value)); }} /></Field>
            ))}
          </div>
          <button type="button" data-run className="btn btn-primary" disabled={!size.w || !px("w") || !px("h")} onClick={save}>Crop</button>
        </>
      )}
      {error && <p role="alert" className="card p-4 font-semibold text-destructive">{error}</p>}
      {result && <Outputs files={[result]} />}
    </div>
  );
}
