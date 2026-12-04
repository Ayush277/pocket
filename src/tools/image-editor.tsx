"use client";

import { useEffect, useRef, useState } from "react";
import { DropZone } from "@/components/tool/DropZone";
import { Controls, defaults, type Option } from "@/components/tool/Runner";
import { errorText, Outputs } from "@/components/tool/ui";
import { encode, loadImage, makeCanvas } from "@/lib/canvas";
import { baseName, type Output } from "@/lib/files";
import { remember } from "@/lib/recent";

const slider = (key: string, label: string, value: number, max: number): Option => ({ key, label, type: "range", value, min: 0, max });
const fields: Option[] = [
  slider("brightness", "Brightness %", 100, 200),
  slider("contrast", "Contrast %", 100, 200),
  slider("saturate", "Saturation %", 100, 200),
  slider("grayscale", "Grayscale %", 0, 100),
  slider("sepia", "Sepia %", 0, 100),
  slider("blur", "Blur px", 0, 20),
  { key: "rotate", label: "Rotate", type: "select", value: "0", options: [["0", "None"], ["90", "90°"], ["180", "180°"], ["270", "270°"]] },
  { key: "flip", label: "Flip horizontally", type: "checkbox", value: false },
  { key: "caption", label: "Caption", type: "text", value: "" },
  { key: "captionSize", label: "Caption size %", type: "range", value: 8, min: 3, max: 20 },
  { key: "captionColor", label: "Caption colour", type: "color", value: "#ffffff" },
];

export function PhotoEditor() {
  const [file, setFile] = useState<File>();
  const [image, setImage] = useState<ImageBitmap | HTMLImageElement>();
  const [values, setValues] = useState(() => defaults(fields));
  const [result, setResult] = useState<Output>();
  const [error, setError] = useState("");
  const [filters, setFilters] = useState(true);
  const preview = useRef<HTMLCanvasElement>(null);

  useEffect(() => setFilters("filter" in CanvasRenderingContext2D.prototype), []);

  useEffect(() => {
    const canvas = preview.current;
    if (!image || !canvas) return;
    const turn = Number(values.rotate);
    const s = Math.min(1, 4096 / Math.max(image.width, image.height));
    const w = image.width * s;
    const h = image.height * s;
    canvas.width = turn % 180 ? h : w;
    canvas.height = turn % 180 ? w : h;
    const ctx = canvas.getContext("2d")!;
    ctx.save();
    ctx.filter = `brightness(${values.brightness}%) contrast(${values.contrast}%) saturate(${values.saturate}%) grayscale(${values.grayscale}%) sepia(${values.sepia}%) blur(${values.blur}px)`;
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate((turn * Math.PI) / 180);
    if (values.flip) ctx.scale(-1, 1);
    ctx.drawImage(image, -w / 2, -h / 2, w, h);
    ctx.restore();
    if (values.caption) {
      const size = (canvas.width * Number(values.captionSize)) / 100;
      ctx.font = `bold ${size}px sans-serif`;
      ctx.textAlign = "center";
      ctx.lineWidth = size / 8;
      ctx.lineJoin = "round";
      ctx.strokeStyle = "rgba(0,0,0,.7)";
      ctx.fillStyle = String(values.captionColor);
      ctx.strokeText(String(values.caption), canvas.width / 2, canvas.height - size * 0.6);
      ctx.fillText(String(values.caption), canvas.width / 2, canvas.height - size * 0.6);
    }
  }, [image, values]);

  async function open(f: File) {
    setError("");
    setResult(undefined);
    try {
      setImage(await loadImage(f));
      setFile(f);
      setValues(defaults(fields));
      remember([f], "photo-editor");
    } catch (e) {
      setError(errorText(e));
    }
  }

  async function save(type: string) {
    try {
      const { canvas, ctx } = makeCanvas(preview.current!.width, preview.current!.height);
      if (type === "image/jpeg") { ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, canvas.width, canvas.height); }
      ctx.drawImage(preview.current!, 0, 0);
      setResult({ name: `${baseName(file!.name)}-edited.${type === "image/jpeg" ? "jpg" : "png"}`, blob: await encode(canvas, type, 0.92) });
    } catch (e) {
      setError(errorText(e));
    }
  }

  return (
    <div className="space-y-4">
      <DropZone kinds={["image"]} title="Drop a photo" compact={Boolean(file)} onPick={([f]) => open(f)} />
      {image && (
        <>
          <canvas ref={preview} aria-label="Preview" className="mx-auto max-h-[60vh] max-w-full" />
          {!filters && <p className="text-destructive">This browser does not support the colour sliders. Rotate, flip and captions still work.</p>}
          <Controls fields={fields} values={values} onChange={(v) => { setValues(v); setResult(undefined); }} />
          <div className="flex flex-wrap gap-3">
            <button type="button" data-run className="btn btn-primary" onClick={() => save("image/png")}>Export PNG</button>
            <button type="button" className="btn" onClick={() => save("image/jpeg")}>Export JPG</button>
            <button type="button" className="btn" onClick={() => setValues(defaults(fields))}>Reset</button>
          </div>
          <p className="text-sm text-muted-foreground">Very large photos are scaled to 4096 pixels on the longest side.</p>
        </>
      )}
      {error && <p role="alert" className="card p-4 font-semibold text-destructive">{error}</p>}
      {result && <Outputs files={[result]} />}
    </div>
  );
}
