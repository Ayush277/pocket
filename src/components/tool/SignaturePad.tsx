"use client";

import { useRef, useState } from "react";
import { makeCanvas, textImage } from "@/lib/canvas";

/** Crops transparent space so the signature sits where it is placed. */
function trim(source: HTMLCanvasElement) {
  const { width, height } = source;
  const data = source.getContext("2d")!.getImageData(0, 0, width, height).data;
  let x0 = width, y0 = height, x1 = -1, y1 = -1;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      if (data[(y * width + x) * 4 + 3] > 0) {
        x0 = Math.min(x0, x); x1 = Math.max(x1, x);
        y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      }
  if (x1 < 0) return undefined;
  const { canvas, ctx } = makeCanvas(x1 - x0 + 1, y1 - y0 + 1);
  ctx.drawImage(source, -x0, -y0);
  return canvas.toDataURL();
}

export function SignaturePad({ onUse }: { onUse: (dataUrl: string) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const [name, setName] = useState("");

  const point = (e: React.PointerEvent) => {
    const r = canvas.current!.getBoundingClientRect();
    return [((e.clientX - r.left) * canvas.current!.width) / r.width, ((e.clientY - r.top) * canvas.current!.height) / r.height] as const;
  };

  return (
    <div className="card space-y-3 p-4">
      <p className="font-bold">Draw your signature, or type it</p>
      <canvas
        ref={canvas}
        width={600}
        height={180}
        aria-label="Signature drawing area"
        className="w-full touch-none rounded border border-dashed border-border bg-white"
        onPointerDown={(e) => {
          drawing.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          const ctx = canvas.current!.getContext("2d")!;
          ctx.lineWidth = 3;
          ctx.lineCap = "round";
          ctx.strokeStyle = "#10206b";
          ctx.beginPath();
          ctx.moveTo(...point(e));
        }}
        onPointerMove={(e) => {
          if (!drawing.current) return;
          const ctx = canvas.current!.getContext("2d")!;
          ctx.lineTo(...point(e));
          ctx.stroke();
        }}
        onPointerUp={() => (drawing.current = false)}
      />
      <div className="flex flex-wrap gap-3">
        <button type="button" className="btn" onClick={() => { const url = trim(canvas.current!); if (url) onUse(url); }}>Use drawing</button>
        <button type="button" className="btn" onClick={() => canvas.current!.getContext("2d")!.clearRect(0, 0, 600, 180)}>Clear</button>
        <input aria-label="Typed signature" className="input !w-auto flex-1" placeholder="Type your name" value={name} onChange={(e) => setName(e.target.value)} />
        <button type="button" className="btn" disabled={!name.trim()} onClick={() => onUse(textImage(name.trim(), 96, "#10206b", "'Snell Roundhand', 'Segoe Script', cursive").toDataURL())}>Use text</button>
      </div>
    </div>
  );
}
