"use client";

import { ArrowDown, ArrowUp, Eye, EyeOff, Trash2, Undo2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { shimmerButtonVariants } from "@/components/relic/shimmer-button";
import { DropZone } from "@/components/tool/DropZone";
import { Controls, defaults, type Option } from "@/components/tool/Runner";
import { ReportTable } from "@/components/tool/Table";
import { errorText, Outputs } from "@/components/tool/ui";
import { encode, loadImage, makeCanvas } from "@/lib/canvas";
import { baseName, formatBytes, textBlob, type Output } from "@/lib/files";
import { inpaint } from "@/lib/inpaint";
import { remember } from "@/lib/recent";
import { define } from "./define";
import { formats, keepType, redraw } from "./image-shared";
import { wrapText } from "./social-more";

const many = { kinds: ["image"], multiple: true, title: "Drop images" };
const extension = (type: string) => type.split("/")[1].replace("jpeg", "jpg").replace("svg+xml", "svg");

async function bitmap(file: Blob, limit = 4096) {
  const img = await loadImage(file);
  const scale = Math.min(1, limit / Math.max(img.width, img.height));
  const { canvas, ctx } = makeCanvas(img.width * scale, img.height * scale);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return { canvas, ctx };
}

const passports: Record<string, [string, number, number]> = {
  in: ["India, UK, EU (35 × 45 mm)", 35, 45],
  us: ["United States (2 × 2 in)", 50.8, 50.8],
  cn: ["China (33 × 48 mm)", 33, 48],
  ca: ["Canada (50 × 70 mm)", 50, 70],
  stamp: ["Stamp size (25 × 30 mm)", 25, 30],
};
const mm = (n: number) => Math.round((n / 25.4) * 300);

const specs = [
  define({
    slug: "exif-viewer",
    files: { kinds: ["image"], title: "Drop a photo" },
    action: "Read details",
    note: "Use Remove Metadata to strip these before sharing.",
    async run({ files: [file] }) {
      const exifr = (await import("exifr")).default;
      const data: Record<string, unknown> = (await exifr.parse(file, { tiff: true, exif: true, gps: true, xmp: true, iptc: true, icc: false }).catch(() => null)) ?? {};
      const show = (v: unknown) => (v instanceof Date ? v.toLocaleString() : v instanceof Uint8Array ? `${v.length} bytes` : typeof v === "object" ? JSON.stringify(v) : String(v)).slice(0, 300);
      const rows = Object.entries(data).filter(([, v]) => v !== undefined && v !== null).map(([k, v]) => [k, show(v)]);
      const img = await loadImage(file);
      const place = typeof data.latitude === "number" ? `This photo records a location: ${(data.latitude as number).toFixed(5)}, ${(data.longitude as number).toFixed(5)}` : rows.length ? "No location found" : "No metadata found";
      return { node: <ReportTable head={["Property", "Value"]} rows={[["File", file.name], ["Size", formatBytes(file.size)], ["Dimensions", `${img.width} × ${img.height}`], ...rows]} note={place} /> };
    },
  }),
  define({
    slug: "image-optimizer",
    files: many,
    action: "Optimize",
    fields: [{ key: "quality", label: "Quality", type: "range", value: 80, min: 40, max: 95, step: 5 }, { key: "max", label: "Longest side (0 keeps size)", type: "number", value: 2560, min: 0 }],
    note: "Each picture is tried in several formats and the smallest is kept. Metadata is removed. Animation is not preserved.",
    async run({ files, values, progress }) {
      const out: Output[] = [];
      for (const [i, file] of files.entries()) {
        progress(`Image ${i + 1} of ${files.length}`);
        const max = Number(values.max) || 0;
        const size = (w: number, h: number): [number, number] => {
          const s = max ? Math.min(1, max / Math.max(w, h)) : 1;
          return [w * s, h * s];
        };
        const tries: Output[] = [];
        for (const type of ["image/webp", "image/avif", keepType(file)]) {
          try {
            const r = await redraw(file, type, Number(values.quality) / 100, size);
            tries.push({ name: r.name, blob: r.blob });
          } catch {
            // This browser cannot save that format.
          }
        }
        if (!tries.length) throw new Error(`${file.name} could not be re-encoded.`);
        const best = tries.sort((a, b) => a.blob.size - b.blob.size)[0];
        out.push(best.blob.size < file.size ? best : { name: file.name, blob: file });
      }
      const before = files.reduce((n, f) => n + f.size, 0);
      const after = out.reduce((n, f) => n + f.blob.size, 0);
      return { files: out, note: `${formatBytes(before)} → ${formatBytes(after)} (${Math.max(0, Math.round((1 - after / before) * 100))}% saved)` };
    },
  }),
  define({
    slug: "batch-image-processor",
    files: many,
    action: "Process all",
    fields: [
      { key: "type", label: "Save as", type: "select", value: "keep", options: [["keep", "Same format"], ...formats] },
      { key: "quality", label: "Quality", type: "range", value: 85, min: 10, max: 100, step: 5 },
      { key: "max", label: "Longest side (0 keeps size)", type: "number", value: 1600, min: 0 },
      { key: "rotate", label: "Rotate", type: "select", value: "0", options: [["0", "None"], ["90", "90°"], ["180", "180°"], ["270", "270°"]] },
      { key: "grey", label: "Greyscale", type: "checkbox", value: false },
      { key: "mark", label: "Watermark text", type: "text", value: "" },
      { key: "name", label: "Name pattern ({name}, {n})", type: "text", value: "{name}" },
    ],
    async run({ files, values, progress }) {
      const out: Output[] = [];
      for (const [i, file] of files.entries()) {
        progress(`Image ${i + 1} of ${files.length}`);
        const img = await loadImage(file);
        const max = Number(values.max) || 0;
        const s = max ? Math.min(1, max / Math.max(img.width, img.height)) : 1;
        const w = img.width * s;
        const h = img.height * s;
        const turn = Number(values.rotate);
        const { canvas, ctx } = makeCanvas(turn % 180 ? h : w, turn % 180 ? w : h);
        const type = values.type === "keep" ? keepType(file) : String(values.type);
        if (type === "image/jpeg") {
          ctx.fillStyle = "#fff";
          ctx.fillRect(0, 0, canvas.width, canvas.height);
        }
        ctx.translate(canvas.width / 2, canvas.height / 2);
        ctx.rotate((turn * Math.PI) / 180);
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(img, -w / 2, -h / 2, w, h);
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        if (values.grey) {
          const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
          for (let p = 0; p < pixels.data.length; p += 4) pixels.data.fill(pixels.data[p] * 0.3 + pixels.data[p + 1] * 0.59 + pixels.data[p + 2] * 0.11, p, p + 3);
          ctx.putImageData(pixels, 0, 0);
        }
        if (values.mark) {
          const size = Math.max(12, canvas.width * 0.035);
          ctx.font = `600 ${size}px system-ui, sans-serif`;
          ctx.textAlign = "right";
          ctx.fillStyle = "rgba(255,255,255,0.85)";
          ctx.shadowColor = "rgba(0,0,0,0.7)";
          ctx.shadowBlur = size / 4;
          ctx.fillText(String(values.mark), canvas.width - size, canvas.height - size);
        }
        const name = String(values.name || "{name}").replaceAll("{name}", baseName(file.name)).replaceAll("{n}", String(i + 1).padStart(3, "0")).replace(/[/\\]/g, "-");
        out.push({ name: `${name}.${extension(type)}`, blob: await encode(canvas, type, Number(values.quality) / 100) });
      }
      return { files: out };
    },
  }),
  define({
    slug: "passport-photo",
    files: { kinds: ["image"], title: "Drop a front facing photo with a plain background" },
    action: "Make photos",
    fields: [
      { key: "kind", label: "Size", type: "select", value: "in", options: Object.entries(passports).map(([k, [l]]) => [k, l]) },
      { key: "zoom", label: "Zoom %", type: "range", value: 100, min: 100, max: 300 },
      { key: "x", label: "Move left or right", type: "range", value: 0, min: -100, max: 100 },
      { key: "y", label: "Move up or down", type: "range", value: 0, min: -100, max: 100 },
      { key: "guide", label: "Draw cut lines on the sheet", type: "checkbox", value: true },
    ],
    note: "Sizes are produced at 300 DPI. This does not check head size, lighting or background rules, so compare with the official requirements.",
    async run({ files: [file], values }) {
      const [, width, height] = passports[String(values.kind)];
      const img = await loadImage(file);
      const { canvas, ctx } = makeCanvas(mm(width), mm(height));
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      const s = Math.max(canvas.width / img.width, canvas.height / img.height) * (Number(values.zoom) / 100);
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, ((canvas.width - img.width * s) / 2) * (1 - Number(values.x) / 100), ((canvas.height - img.height * s) / 2) * (1 - Number(values.y) / 100), img.width * s, img.height * s);
      // A 6 × 4 inch print.
      const sheet = makeCanvas(1800, 1200);
      sheet.ctx.fillStyle = "#fff";
      sheet.ctx.fillRect(0, 0, 1800, 1200);
      const gap = 30;
      const columns = Math.floor((1800 - gap) / (canvas.width + gap));
      const rows = Math.floor((1200 - gap) / (canvas.height + gap));
      for (let r = 0; r < rows; r++)
        for (let c = 0; c < columns; c++) {
          const x = (1800 - columns * canvas.width - (columns - 1) * gap) / 2 + c * (canvas.width + gap);
          const y = (1200 - rows * canvas.height - (rows - 1) * gap) / 2 + r * (canvas.height + gap);
          sheet.ctx.drawImage(canvas, x, y);
          if (values.guide) sheet.ctx.strokeRect(x - 0.5, y - 0.5, canvas.width + 1, canvas.height + 1);
        }
      return {
        files: [{ name: `${baseName(file.name)}-passport.jpg`, blob: await encode(canvas, "image/jpeg", 0.95) }, { name: `${baseName(file.name)}-print-sheet-6x4.jpg`, blob: await encode(sheet.canvas, "image/jpeg", 0.95) }],
        note: `${columns * rows} photos on a 6 × 4 inch sheet. Print at actual size.`,
      };
    },
  }),
  define({
    slug: "collage-maker",
    files: { kinds: ["image"], multiple: true, min: 2, title: "Drop two or more pictures" },
    action: "Make collage",
    fields: [
      { key: "columns", label: "Columns", type: "range", value: 2, min: 1, max: 6 },
      { key: "shape", label: "Cell shape", type: "select", value: "1", options: [["1", "Square"], ["0.8", "Portrait 4:5"], ["1.5", "Landscape 3:2"], ["1.7778", "Wide 16:9"]] },
      { key: "width", label: "Width in pixels", type: "number", value: 2000, min: 400, max: 6000 },
      { key: "gap", label: "Gap", type: "range", value: 20, min: 0, max: 80 },
      { key: "radius", label: "Corner radius", type: "range", value: 16, min: 0, max: 80 },
      { key: "background", label: "Background", type: "color", value: "#ffffff" },
    ],
    async run({ files, values, progress }) {
      const columns = Math.min(Number(values.columns), files.length);
      const rows = Math.ceil(files.length / columns);
      const width = Math.min(6000, Math.max(400, Number(values.width) || 2000));
      const gap = Number(values.gap);
      const cw = (width - gap * (columns + 1)) / columns;
      const ch = cw / Number(values.shape);
      const height = rows * ch + gap * (rows + 1);
      if (width * height > 50_000_000) throw new Error("That collage is too large. Reduce the width or add columns.");
      const { canvas, ctx } = makeCanvas(width, height);
      ctx.fillStyle = String(values.background);
      ctx.fillRect(0, 0, width, height);
      for (const [i, file] of files.entries()) {
        progress(`Image ${i + 1} of ${files.length}`);
        const img = await loadImage(file);
        const inRow = Math.floor(i / columns) === rows - 1 ? files.length - columns * (rows - 1) : columns;
        const offset = ((columns - inRow) * (cw + gap)) / 2;
        const x = offset + gap + (i % columns) * (cw + gap);
        const y = gap + Math.floor(i / columns) * (ch + gap);
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(x, y, cw, ch, Number(values.radius));
        ctx.clip();
        const s = Math.max(cw / img.width, ch / img.height);
        ctx.drawImage(img, x + (cw - img.width * s) / 2, y + (ch - img.height * s) / 2, img.width * s, img.height * s);
        ctx.restore();
      }
      return { files: [{ name: "collage.jpg", blob: await encode(canvas, "image/jpeg", 0.92) }] };
    },
  }),
  define({
    slug: "image-to-svg",
    files: { kinds: ["image"], title: "Drop a logo, drawing or simple picture" },
    action: "Trace",
    fields: [
      { key: "colors", label: "Colours", type: "range", value: 8, min: 2, max: 32 },
      { key: "detail", label: "Smoothing", type: "range", value: 1, min: 0.1, max: 5, step: 0.1 },
      { key: "noise", label: "Ignore specks below (pixels)", type: "range", value: 8, min: 0, max: 40 },
      { key: "blur", label: "Blur before tracing", type: "range", value: 0, min: 0, max: 5 },
    ],
    note: "Tracing suits flat artwork. Photographs become large files that look like posters.",
    async run({ files: [file], values }) {
      const tracer = (await import("imagetracerjs")).default;
      const { canvas, ctx } = await bitmap(file, 1200);
      const svg = tracer.imagedataToSVG(ctx.getImageData(0, 0, canvas.width, canvas.height), { numberofcolors: Number(values.colors), ltres: Number(values.detail), qtres: Number(values.detail), pathomit: Number(values.noise), blurradius: Number(values.blur), viewbox: true, strokewidth: 1, colorquantcycles: 3 });
      return { files: [{ name: `${baseName(file.name)}.svg`, blob: textBlob(svg, "image/svg+xml") }] };
    },
  }),
];

const shotFields: Option[] = [
  { key: "padding", label: "Padding %", type: "range", value: 8, min: 0, max: 20 },
  { key: "radius", label: "Corner radius", type: "range", value: 18, min: 0, max: 60 },
  { key: "shadow", label: "Shadow", type: "range", value: 45, min: 0, max: 100 },
  { key: "from", label: "Background from", type: "color", value: "#e5533d" },
  { key: "to", label: "Background to", type: "color", value: "#2b1d5c" },
  { key: "frame", label: "Window frame", type: "select", value: "light", options: [["none", "None"], ["light", "Light"], ["dark", "Dark"]] },
  { key: "ratio", label: "Canvas shape", type: "select", value: "auto", options: [["auto", "Fit the picture"], ["1", "Square"], ["1.7778", "16:9"], ["1.3333", "4:3"], ["0.8", "4:5"]] },
  { key: "title", label: "Caption above", type: "text", value: "" },
];

function paintShot(img: HTMLCanvasElement, v: Record<string, string | number | boolean>) {
  const bar = v.frame === "none" ? 0 : Math.max(28, img.width * 0.032);
  const pad = (Math.max(img.width, img.height) * Number(v.padding)) / 100;
  const title = v.title ? Math.max(24, img.width * 0.035) : 0;
  let width = img.width + pad * 2;
  let height = img.height + bar + pad * 2 + title * 2;
  if (v.ratio !== "auto") {
    const ratio = Number(v.ratio);
    if (width / height > ratio) height = width / ratio;
    else width = height * ratio;
  }
  const { canvas, ctx } = makeCanvas(width, height);
  const fill = ctx.createLinearGradient(0, 0, width, height);
  fill.addColorStop(0, String(v.from));
  fill.addColorStop(1, String(v.to));
  ctx.fillStyle = fill;
  ctx.fillRect(0, 0, width, height);
  const x = (width - img.width) / 2;
  const y = (height - img.height - bar + title * 2) / 2;
  const radius = (Number(v.radius) * img.width) / 1200;
  if (title) {
    ctx.font = `600 ${title}px system-ui, sans-serif`;
    ctx.fillStyle = "#fff";
    ctx.textAlign = "center";
    ctx.fillText(wrapText(ctx, String(v.title), img.width)[0], width / 2, y - title * 0.8);
  }
  ctx.save();
  ctx.shadowColor = `rgba(0,0,0,${Number(v.shadow) / 140})`;
  ctx.shadowBlur = img.width * 0.05;
  ctx.shadowOffsetY = img.width * 0.015;
  ctx.fillStyle = v.frame === "dark" ? "#202024" : "#f4f4f5";
  ctx.beginPath();
  ctx.roundRect(x, y, img.width, img.height + bar, radius);
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, img.width, img.height + bar, radius);
  ctx.clip();
  ctx.drawImage(img, x, y + bar);
  if (bar)
    ["#ff5f57", "#febc2e", "#28c840"].forEach((color, i) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x + bar * (0.6 + i * 0.55), y + bar / 2, bar * 0.17, 0, Math.PI * 2);
      ctx.fill();
    });
  ctx.restore();
  return canvas;
}

function Screenshot() {
  const [source, setSource] = useState<{ canvas: HTMLCanvasElement; name: string }>();
  const [values, setValues] = useState(() => defaults(shotFields));
  const [preview, setPreview] = useState("");
  const [result, setResult] = useState<Output>();
  const [error, setError] = useState("");

  useEffect(() => {
    setResult(undefined);
    if (source) setPreview(paintShot(source.canvas, values).toDataURL("image/jpeg", 0.85));
  }, [source, values]);

  async function open(file: File) {
    try {
      setError("");
      setSource({ canvas: (await bitmap(file, 3000)).canvas, name: baseName(file.name) });
      remember([file], "screenshot-studio");
    } catch (e) {
      setError(errorText(e));
    }
  }

  async function capture() {
    setError("");
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true });
      try {
        const video = document.createElement("video");
        video.muted = true;
        video.srcObject = stream;
        await video.play();
        await new Promise((r) => setTimeout(r, 400));
        const { canvas, ctx } = makeCanvas(video.videoWidth, video.videoHeight);
        ctx.drawImage(video, 0, 0);
        setSource({ canvas, name: "capture" });
      } finally {
        stream.getTracks().forEach((t) => t.stop());
      }
    } catch (e) {
      setError(e instanceof DOMException && e.name === "NotAllowedError" ? "Screen capture was cancelled." : "This browser could not capture the screen. Paste or open a screenshot instead.");
    }
  }

  return (
    <div className="space-y-5">
      <DropZone kinds={["image"]} title="Drop or paste a screenshot" compact={Boolean(source)} onPick={([f]) => open(f)} />
      <button type="button" className="btn" onClick={capture}>Capture a screen or window</button>
      {error && <p role="alert" className="card p-4 text-destructive">{error}</p>}
      {source && (
        <>
          <Controls fields={shotFields} values={values} onChange={setValues} />
          {preview && <img data-result src={preview} alt="Styled screenshot preview" className="mx-auto max-h-[28rem] max-w-full rounded-xl" />}
          <button type="button" data-run className={shimmerButtonVariants()} onClick={async () => setResult({ name: `${source.name}-styled.png`, blob: await encode(paintShot(source.canvas, values), "image/png") })}>Export PNG</button>
        </>
      )}
      {result && <Outputs files={[result]} />}
    </div>
  );
}

function ObjectRemover() {
  const [name, setName] = useState("");
  const [brush, setBrush] = useState(30);
  const [ready, setReady] = useState(false);
  const [painted, setPainted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [steps, setSteps] = useState<ImageData[]>([]);
  const [result, setResult] = useState<Output>();
  const [error, setError] = useState("");
  const view = useRef<HTMLCanvasElement>(null);
  const overlay = useRef<HTMLCanvasElement>(null);
  const last = useRef<[number, number]>(undefined);

  async function open(file: File) {
    try {
      setError("");
      const { canvas } = await bitmap(file, 2000);
      for (const target of [view.current!, overlay.current!]) {
        target.width = canvas.width;
        target.height = canvas.height;
      }
      view.current!.getContext("2d")!.drawImage(canvas, 0, 0);
      setName(baseName(file.name));
      setReady(true);
      setPainted(false);
      setSteps([]);
      setResult(undefined);
      remember([file], "object-remover");
    } catch (e) {
      setError(errorText(e));
    }
  }

  function paint(e: React.PointerEvent<HTMLCanvasElement>) {
    const c = overlay.current!;
    const r = c.getBoundingClientRect();
    const scale = c.width / r.width;
    const point: [number, number] = [(e.clientX - r.left) * scale, (e.clientY - r.top) * scale];
    const ctx = c.getContext("2d")!;
    ctx.strokeStyle = "rgb(229,83,61)";
    ctx.lineWidth = brush * scale;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(...(last.current ?? point));
    ctx.lineTo(point[0] + 0.01, point[1]);
    ctx.stroke();
    last.current = point;
    setPainted(true);
  }

  function erase() {
    setBusy(true);
    setTimeout(async () => {
      try {
        const c = view.current!;
        const ctx = c.getContext("2d")!;
        const marks = overlay.current!.getContext("2d")!.getImageData(0, 0, c.width, c.height);
        const mask = new Uint8Array(c.width * c.height);
        let count = 0;
        for (let i = 0; i < mask.length; i++) if (marks.data[i * 4 + 3] > 20) (mask[i] = 1), count++;
        if (count > mask.length * 0.35) throw new Error("Select a smaller area. This method works on small objects.");
        const before = ctx.getImageData(0, 0, c.width, c.height);
        setSteps((s) => [...s.slice(-4), before]);
        ctx.putImageData(inpaint(ctx.getImageData(0, 0, c.width, c.height), mask), 0, 0);
        overlay.current!.getContext("2d")!.clearRect(0, 0, c.width, c.height);
        setPainted(false);
        setResult({ name: `${name}-cleaned.png`, blob: await encode(c, "image/png") });
        setError("");
      } catch (e) {
        setError(errorText(e));
      }
      setBusy(false);
    }, 30);
  }

  return (
    <div className="space-y-5">
      <DropZone kinds={["image"]} title="Drop a picture" compact={ready} onPick={([f]) => open(f)} />
      <div className={ready ? "space-y-4" : "hidden"}>
        <p className="text-sm text-muted-foreground">Paint over what you want gone, then press Remove. The fill is calculated from the surrounding pixels (no AI), so it works best on small items against simple backgrounds.</p>
        <label className="flex items-center gap-3 text-sm">Brush <input type="range" min={5} max={80} value={brush} onChange={(e) => setBrush(Number(e.target.value))} /></label>
        <div className="relative mx-auto w-fit max-w-full">
          <canvas ref={view} className="block max-h-[32rem] max-w-full" />
          <canvas ref={overlay} data-surface className="absolute inset-0 size-full cursor-crosshair touch-none opacity-50"
            onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); last.current = undefined; paint(e); }}
            onPointerMove={(e) => e.buttons && paint(e)}
            onPointerUp={() => (last.current = undefined)} />
        </div>
        <div className="flex flex-wrap gap-3">
          <button type="button" data-run className={shimmerButtonVariants()} disabled={!painted || busy} onClick={erase}>{busy ? "Removing…" : "Remove"}</button>
          <button type="button" className="btn" disabled={!steps.length} onClick={() => { view.current!.getContext("2d")!.putImageData(steps.at(-1)!, 0, 0); setSteps(steps.slice(0, -1)); setResult(undefined); }}><Undo2 className="size-4" /> Undo</button>
        </div>
      </div>
      {error && <p role="alert" className="card p-4 text-destructive">{error}</p>}
      {result && <Outputs files={[result]} />}
    </div>
  );
}

type Layer = { id: number; name: string; image?: HTMLCanvasElement; text?: string; color: string; x: number; y: number; scale: number; rotate: number; opacity: number; blend: string; visible: boolean };

const layerSize = (ctx: CanvasRenderingContext2D, l: Layer) => {
  if (l.image) return [l.image.width * l.scale, l.image.height * l.scale];
  ctx.font = `700 ${64 * l.scale}px system-ui, sans-serif`;
  return [ctx.measureText(l.text ?? "").width, 76 * l.scale];
};

function Layers() {
  const [size, setSize] = useState<[number, number]>([1200, 800]);
  const [background, setBackground] = useState("#ffffff");
  const [layers, setLayers] = useState<Layer[]>([]);
  const [selected, setSelected] = useState(0);
  const [result, setResult] = useState<Output>();
  const [error, setError] = useState("");
  const canvas = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ x: number; y: number }>(undefined);
  const ids = useRef(1);

  const draw = (target: HTMLCanvasElement, outline: boolean) => {
    [target.width, target.height] = size;
    const ctx = target.getContext("2d")!;
    if (background !== "transparent") {
      ctx.fillStyle = background;
      ctx.fillRect(0, 0, ...size);
    }
    for (const l of layers.filter((l) => l.visible)) {
      const [w, h] = layerSize(ctx, l);
      ctx.save();
      ctx.translate(l.x, l.y);
      ctx.rotate((l.rotate * Math.PI) / 180);
      ctx.globalAlpha = l.opacity / 100;
      ctx.globalCompositeOperation = l.blend as GlobalCompositeOperation;
      if (l.image) ctx.drawImage(l.image, -w / 2, -h / 2, w, h);
      else {
        ctx.fillStyle = l.color;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(l.text ?? "", 0, 0);
      }
      ctx.restore();
      if (outline && l.id === selected) {
        ctx.save();
        ctx.translate(l.x, l.y);
        ctx.rotate((l.rotate * Math.PI) / 180);
        ctx.strokeStyle = "#e5533d";
        ctx.setLineDash([8, 6]);
        ctx.lineWidth = Math.max(2, size[0] / 500);
        ctx.strokeRect(-w / 2, -h / 2, w, h);
        ctx.restore();
      }
    }
  };
  useEffect(() => {
    draw(canvas.current!, true);
    setResult(undefined);
  }, [layers, size, background, selected]);

  const add = (layer: Partial<Layer>) => {
    const id = ids.current++;
    setLayers((l) => [...l, { id, name: `Layer ${id}`, color: "#111111", x: size[0] / 2, y: size[1] / 2, scale: 1, rotate: 0, opacity: 100, blend: "source-over", visible: true, ...layer }]);
    setSelected(id);
  };

  async function open(files: File[]) {
    setError("");
    try {
      let first = layers.length === 0;
      for (const file of files) {
        const { canvas: image } = await bitmap(file, 3000);
        if (first) setSize([image.width, image.height]);
        add({ name: file.name, image, ...(first ? { x: image.width / 2, y: image.height / 2 } : { scale: Math.min(1, size[0] / image.width / 2) }) });
        first = false;
      }
      remember(files, "layered-editor");
    } catch (e) {
      setError(errorText(e));
    }
  }

  const active = layers.find((l) => l.id === selected);
  const change = (patch: Partial<Layer>) => setLayers((list) => list.map((l) => (l.id === selected ? { ...l, ...patch } : l)));
  const move = (i: number, by: number) => setLayers((list) => {
    const next = [...list];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    return next;
  });
  const point = (e: React.PointerEvent) => {
    const r = canvas.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) * size[0]) / r.width, y: ((e.clientY - r.top) * size[1]) / r.height };
  };
  const slider = (label: string, key: "scale" | "rotate" | "opacity", min: number, max: number, step: number) => (
    <label className="flex items-center gap-2 text-sm"><span className="w-20">{label}</span><input type="range" className="flex-1" min={min} max={max} step={step} value={active![key]} onChange={(e) => change({ [key]: Number(e.target.value) })} /></label>
  );

  return (
    <div className="space-y-4">
      <DropZone kinds={["image"]} multiple title="Add pictures as layers" compact={layers.length > 0} onPick={open} />
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="btn" onClick={() => add({ text: "Your text", name: "Text" })}>Add text</button>
        <label className="flex items-center gap-2 text-sm">Background <input type="color" value={background} onChange={(e) => setBackground(e.target.value)} className="input !h-10 !w-14" /></label>
        <button type="button" className="btn" onClick={() => setBackground("transparent")}>Transparent</button>
      </div>
      <canvas ref={canvas} data-surface aria-label="Canvas. Drag the selected layer to move it." className="card mx-auto block max-h-[30rem] max-w-full touch-none bg-[repeating-conic-gradient(#8883_0_25%,transparent_0_50%)] bg-[length:20px_20px]"
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); drag.current = point(e); }}
        onPointerMove={(e) => {
          if (!drag.current || !active) return;
          const p = point(e);
          change({ x: active.x + p.x - drag.current.x, y: active.y + p.y - drag.current.y });
          drag.current = p;
        }}
        onPointerUp={() => (drag.current = undefined)} />
      {layers.length > 0 && (
        <ul className="space-y-1">
          {layers.map((l, i) => (
            <li key={l.id} className={`card flex items-center gap-1 p-2 ${l.id === selected ? "!border-brand" : ""}`}>
              <button type="button" className="min-w-0 flex-1 truncate text-left text-sm" onClick={() => setSelected(l.id)}>{l.text ?? l.name}</button>
              <button type="button" className="btn !p-1.5" aria-label={l.visible ? "Hide layer" : "Show layer"} onClick={() => setLayers(layers.map((x) => (x.id === l.id ? { ...x, visible: !x.visible } : x)))}>{l.visible ? <Eye className="size-3.5" /> : <EyeOff className="size-3.5" />}</button>
              <button type="button" className="btn !p-1.5" aria-label="Move layer down" disabled={i === 0} onClick={() => move(i, -1)}><ArrowDown className="size-3.5" /></button>
              <button type="button" className="btn !p-1.5" aria-label="Move layer up" disabled={i === layers.length - 1} onClick={() => move(i, 1)}><ArrowUp className="size-3.5" /></button>
              <button type="button" className="btn !p-1.5" aria-label="Delete layer" onClick={() => setLayers(layers.filter((x) => x.id !== l.id))}><Trash2 className="size-3.5" /></button>
            </li>
          ))}
        </ul>
      )}
      {active && (
        <div className="card space-y-2 p-4">
          {active.text !== undefined && <div className="flex gap-2"><input aria-label="Layer text" className="input" value={active.text} onChange={(e) => change({ text: e.target.value })} /><input aria-label="Text colour" type="color" className="input !h-10 !w-14" value={active.color} onChange={(e) => change({ color: e.target.value })} /></div>}
          {slider("Size", "scale", 0.05, 4, 0.05)}
          {slider("Rotation", "rotate", -180, 180, 1)}
          {slider("Opacity", "opacity", 0, 100, 1)}
          <label className="flex items-center gap-2 text-sm"><span className="w-20">Blend</span><select className="input" value={active.blend} onChange={(e) => change({ blend: e.target.value })}>{[["source-over", "Normal"], ["multiply", "Multiply"], ["screen", "Screen"], ["overlay", "Overlay"], ["darken", "Darken"], ["lighten", "Lighten"], ["difference", "Difference"]].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
        </div>
      )}
      <button type="button" data-run className={shimmerButtonVariants()} disabled={!layers.length} onClick={async () => { const c = document.createElement("canvas"); draw(c, false); setResult({ name: "artwork.png", blob: await encode(c, "image/png") }); }}>Export PNG</button>
      {error && <p role="alert" className="card p-4 text-destructive">{error}</p>}
      {result && <Outputs files={[result]} />}
    </div>
  );
}

export default { ...Object.fromEntries(specs), "screenshot-studio": Screenshot, "object-remover": ObjectRemover, "layered-editor": Layers };
