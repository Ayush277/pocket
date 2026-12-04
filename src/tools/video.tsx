"use client";

import { ArrowDown, ArrowUp, X } from "lucide-react";
import { useState } from "react";
import { shimmerButtonVariants } from "@/components/relic/shimmer-button";
import { DropZone } from "@/components/tool/DropZone";
import { Busy, type Option } from "@/components/tool/Runner";
import { ReportTable } from "@/components/tool/Table";
import { errorText, Outputs, useObjectUrl } from "@/components/tool/ui";
import { fromSrt, toSrt, toVtt } from "@/lib/ai/captions";
import { models } from "@/lib/ai/models";
import { decodeAudio } from "@/lib/audio";
import { encode, makeCanvas } from "@/lib/canvas";
import { baseName, formatBytes, textBlob, type Output } from "@/lib/files";
import { remember } from "@/lib/recent";
import { audioFormats, compose, convert, encodeAudio, framesAt, openMedia, openVideo, type Clip, type Container } from "@/lib/video";
import { define } from "./define";
import { speechFields, transcribe } from "./speech";

const one = { kinds: ["video"], title: "Drop a video" };
const note = "Video is processed on this device. Long or large files need patience and memory.";
const formatField: Option = { key: "to", label: "Save as", type: "select", value: "mp4", options: [["mp4", "MP4"], ["webm", "WebM"], ["mov", "MOV"], ["mkv", "MKV"]] };
const seconds = (v: unknown) => Math.max(0, Number(v) || 0);
const done = (file: File, suffix: string, blob: Blob, ext: string, text?: string) => ({ files: [{ name: `${baseName(file.name)}-${suffix}.${ext}`, blob }], note: text ?? `${formatBytes(file.size)} → ${formatBytes(blob.size)}` });
const soundNote = (silent: boolean) => (silent ? " · the sound could not be converted in this browser" : "");
const clock = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, "0")}`;

const specs = [
  define({
    slug: "video-compressor",
    files: one,
    action: "Compress",
    note,
    fields: [
      { key: "mode", label: "Aim for", type: "select", value: "medium", options: [["high", "High quality"], ["medium", "Balanced"], ["low", "Small file"], ["size", "A target size"]] },
      { key: "mb", label: "Target size (MB)", type: "number", value: 20, min: 1 },
      { key: "height", label: "Largest height", type: "select", value: "720", options: [["0", "Keep"], ["1080", "1080p"], ["720", "720p"], ["480", "480p"], ["360", "360p"]] },
    ],
    async run({ files: [file], values, progress }) {
      const media = await openVideo(file);
      const limit = Number(values.height);
      const height = limit && limit < media.height ? limit : media.height;
      const width = (media.width * height) / media.height;
      const perPixel = ({ high: 0.1, medium: 0.06, low: 0.035 } as Record<string, number>)[String(values.mode)];
      const audio = media.audio ? 128_000 : 0;
      const bitrate = values.mode === "size" ? (Math.max(1, Number(values.mb)) * 8e6 * 0.96) / media.duration - audio : width * height * 30 * perPixel;
      if (bitrate < 60_000) throw new Error("That target is too small for a video of this length.");
      const result = await convert(file, { to: "mp4", video: { height: Math.round(height / 2) * 2, bitrate: Math.round(bitrate), forceTranscode: true }, audio: { bitrate: 128_000 }, progress });
      const bigger = result.blob.size >= file.size ? " (not smaller: keep your original)" : "";
      return done(file, "compressed", result.blob, "mp4", `${formatBytes(file.size)} → ${formatBytes(result.blob.size)}${bigger}${soundNote(result.silent)}`);
    },
  }),
  define({
    slug: "video-converter",
    files: one,
    action: "Convert",
    note,
    fields: [formatField, { key: "mute", label: "Remove sound", type: "checkbox", value: false }],
    async run({ files: [file], values, progress }) {
      const to = values.to as Container;
      const result = await convert(file, { to, audio: values.mute ? { discard: true } : undefined, progress });
      return done(file, "converted", result.blob, to, `${formatBytes(result.blob.size)}${soundNote(result.silent)}`);
    },
  }),
  define({
    slug: "video-trimmer",
    files: one,
    action: "Trim",
    note,
    fields: [{ key: "start", label: "Start (seconds)", type: "number", value: 0, min: 0, step: 0.1 }, { key: "end", label: "End (seconds, 0 is the end)", type: "number", value: 0, min: 0, step: 0.1 }, formatField],
    async run({ files: [file], values, progress }) {
      const { duration } = await openVideo(file);
      const start = seconds(values.start);
      const end = Math.min(duration, seconds(values.end) || duration);
      if (start >= end) throw new Error(`Choose a start before the end. The video is ${duration.toFixed(1)} seconds long.`);
      const to = values.to as Container;
      const result = await convert(file, { to, trim: { start, end }, progress });
      return done(file, "trimmed", result.blob, to, `${(end - start).toFixed(1)} seconds${soundNote(result.silent)}`);
    },
  }),
  define({
    slug: "video-cropper",
    files: one,
    action: "Crop",
    note,
    fields: [
      ...(["top", "right", "bottom", "left"] as const).map((k): Option => ({ key: k, label: `Cut from ${k} (%)`, type: "number", value: 10, min: 0, max: 90 })),
      formatField,
    ],
    async run({ files: [file], values, progress }) {
      const media = await openVideo(file);
      const [t, r, b, l] = ["top", "right", "bottom", "left"].map((k) => seconds(values[k]) / 100);
      if (l + r >= 0.95 || t + b >= 0.95) throw new Error("That would crop away the whole picture.");
      const even = (n: number) => Math.max(2, Math.floor(n / 2) * 2);
      const crop = { left: even(media.width * l) % media.width, top: even(media.height * t) % media.height, width: even(media.width * (1 - l - r)), height: even(media.height * (1 - t - b)) };
      if (!l) crop.left = 0;
      if (!t) crop.top = 0;
      const to = values.to as Container;
      const result = await convert(file, { to, video: { crop }, progress });
      return done(file, "cropped", result.blob, to, `${crop.width} × ${crop.height}${soundNote(result.silent)}`);
    },
  }),
  define({
    slug: "video-merger",
    files: { kinds: ["video"], multiple: true, min: 2, title: "Drop two or more videos, in order" },
    action: "Merge",
    note: "The first video sets the picture size; others are fitted inside it. Everything is re-encoded.",
    async run({ files, progress }) {
      const first = await openVideo(files[0]);
      const result = await compose(files.map((file) => ({ file, start: 0, end: 0 })), { width: first.width, height: first.height, progress });
      return { files: [{ name: `merged.${result.ext}`, blob: result.blob }], note: `${result.seconds.toFixed(1)} seconds` };
    },
  }),
  define({
    slug: "video-speed-changer",
    files: one,
    action: "Change speed",
    note: "Sound keeps its pitch.",
    fields: [{ key: "speed", label: "Speed", type: "select", value: "1.5", options: ["0.25", "0.5", "0.75", "1.25", "1.5", "2", "3", "4"].map((s) => [s, `${s}×`]) }, { key: "mute", label: "Remove sound", type: "checkbox", value: false }],
    async run({ files: [file], values, progress }) {
      const media = await openVideo(file);
      const result = await compose([{ file, start: 0, end: media.duration, speed: Number(values.speed) }], { width: media.width, height: media.height, mute: Boolean(values.mute), progress });
      return done(file, `${values.speed}x`, result.blob, result.ext, `${result.seconds.toFixed(1)} seconds`);
    },
  }),
  define({
    slug: "social-video-formats",
    files: one,
    action: "Reformat",
    note,
    fields: [
      { key: "size", label: "Format", type: "select", value: "1080x1920", options: [["1080x1920", "Vertical 9:16 (Reels, Shorts, TikTok)"], ["1080x1080", "Square 1:1"], ["1080x1350", "Portrait 4:5"], ["1920x1080", "Wide 16:9"], ["1280x720", "Wide 16:9, smaller"]] },
      { key: "fit", label: "Fit", type: "select", value: "cover", options: [["cover", "Fill and crop"], ["contain", "Show everything with bars"]] },
    ],
    async run({ files: [file], values, progress }) {
      const [width, height] = String(values.size).split("x").map(Number);
      const result = await convert(file, { to: "mp4", video: { width, height, fit: values.fit as "cover", forceTranscode: true }, progress });
      return done(file, String(values.size), result.blob, "mp4", `${width} × ${height}${soundNote(result.silent)}`);
    },
  }),
  define({
    slug: "video-thumbnail",
    files: one,
    action: "Capture",
    fields: [{ key: "mode", label: "Make", type: "select", value: "one", options: [["one", "One frame"], ["sheet", "Contact sheet of 12 frames"]] }, { key: "at", label: "Time (seconds)", type: "number", value: 1, min: 0, step: 0.1 }],
    async run({ files: [file], values }) {
      const { duration } = await openVideo(file);
      if (values.mode === "one") {
        for await (const f of framesAt(file, [Math.min(seconds(values.at), Math.max(0, duration - 0.05))]))
          return { files: [{ name: `${baseName(file.name)}-thumbnail.jpg`, blob: await encode(f.canvas, "image/jpeg", 0.92) }] };
        throw new Error("No frame was found at that time.");
      }
      const times = Array.from({ length: 12 }, (_, i) => (duration * (i + 0.5)) / 12);
      let sheet: ReturnType<typeof makeCanvas> | undefined;
      let i = 0;
      for await (const f of framesAt(file, times, 480)) {
        const h = f.canvas.height;
        sheet ??= makeCanvas(f.canvas.width * 3 + 32, h * 4 + 40);
        const x = 8 + (i % 3) * (f.canvas.width + 8);
        const y = 8 + Math.floor(i / 3) * (h + 8);
        sheet.ctx.drawImage(f.canvas, x, y);
        sheet.ctx.fillStyle = "#fff";
        sheet.ctx.font = "600 18px system-ui";
        sheet.ctx.fillText(clock(f.time), x + 8, y + h - 10);
        i++;
      }
      return { files: [{ name: `${baseName(file.name)}-contact-sheet.jpg`, blob: await encode(sheet!.canvas, "image/jpeg", 0.9) }] };
    },
  }),
  define({
    slug: "frame-extractor",
    files: one,
    action: "Extract frames",
    fields: [{ key: "every", label: "One frame every (seconds)", type: "number", value: 1, min: 0.05, step: 0.05 }, { key: "type", label: "Format", type: "select", value: "image/jpeg", options: [["image/jpeg", "JPG"], ["image/png", "PNG"]] }],
    note: "Up to 300 frames at a time.",
    async run({ files: [file], values, progress }) {
      const { duration } = await openVideo(file);
      const every = Math.max(0.05, Number(values.every) || 1);
      const times = Array.from({ length: Math.min(300, Math.ceil(duration / every)) }, (_, i) => i * every).filter((t) => t < duration);
      const files: Output[] = [];
      for await (const f of framesAt(file, times)) {
        progress(`Frame ${files.length + 1} of ${times.length}`);
        files.push({ name: `${baseName(file.name)}-${String(files.length + 1).padStart(4, "0")}.${values.type === "image/png" ? "png" : "jpg"}`, blob: await encode(f.canvas, String(values.type), 0.9) });
      }
      return { files };
    },
  }),
  define({
    slug: "video-metadata",
    files: { kinds: ["video", "audio"], title: "Drop a video or audio file" },
    action: "Read details",
    async run({ files: [file] }) {
      const media = await openMedia(file);
      const rows: (string | number)[][] = [["File", file.name], ["Size", formatBytes(file.size)], ["Container", (await media.input.getFormat()).name], ["Duration", clock(media.duration)], ["Overall bitrate", `${Math.round((file.size * 8) / media.duration / 1000)} kbps`]];
      if (media.video) {
        const stats = await media.video.computePacketStats(200);
        rows.push(["Video codec", String(await media.video.getCodec())], ["Dimensions", `${media.width} × ${media.height}`], ["Frames per second", stats.averagePacketRate.toFixed(2)], ["Video bitrate", `${Math.round(stats.averageBitrate / 1000)} kbps`]);
      }
      if (media.audio) rows.push(["Audio codec", String(await media.audio.getCodec())], ["Sample rate", `${await media.audio.getSampleRate()} Hz`], ["Channels", await media.audio.getNumberOfChannels()]);
      for (const [k, v] of Object.entries(await media.input.getMetadataTags())) if (typeof v === "string" || v instanceof Date) rows.push([k, String(v)]);
      return { node: <ReportTable head={["Property", "Value"]} rows={rows} /> };
    },
  }),
  define({
    slug: "extract-audio",
    files: { kinds: ["video", "audio"], title: "Drop a video" },
    action: "Extract sound",
    fields: [{ key: "format", label: "Save as", type: "select", value: "mp3", options: audioFormats }],
    async run({ files: [file], values, progress }) {
      progress("Decoding sound");
      const pcm = await decodeAudio(file);
      progress("Encoding");
      return done(file, "audio", await encodeAudio(pcm, String(values.format)), String(values.format));
    },
  }),
  define({
    slug: "automatic-subtitles",
    files: { kinds: ["video", "audio"], title: "Drop a video or recording" },
    action: "Create subtitles",
    fields: [...speechFields, { key: "burn", label: "Also burn the subtitles into the video", type: "checkbox", value: false }],
    note: `Speech recognition runs on this device with OpenAI's Whisper (${models["whisper-tiny"].license}). The model is downloaded from Hugging Face on first use. Check the text: recognition makes mistakes.`,
    async run({ files: [file], values, progress }) {
      const { chunks, text } = await transcribe(file, values, progress);
      if (!chunks.length) throw new Error("No speech was found.");
      const name = baseName(file.name);
      const files: Output[] = [{ name: `${name}.srt`, blob: textBlob(toSrt(chunks)) }, { name: `${name}.vtt`, blob: textBlob(toVtt(chunks), "text/vtt") }];
      if (values.burn) {
        const media = await openVideo(file);
        const video = await compose([{ file, start: 0, end: media.duration, captions: chunks }], { width: media.width, height: media.height, progress });
        files.unshift({ name: `${name}-subtitled.${video.ext}`, blob: video.blob });
      }
      return { files, text: toSrt(chunks), textName: `${name}.srt`, note: `${chunks.length} captions · ${text.split(/\s+/).length} words` };
    },
  }),
  define({
    slug: "burn-subtitles",
    files: { kinds: ["any"], multiple: true, min: 2, title: "Drop a video and its .srt or .vtt file" },
    action: "Burn in",
    async run({ files, progress }) {
      const captions = files.find((f) => /\.(srt|vtt)$/i.test(f.name));
      const file = files.find((f) => f !== captions);
      if (!captions || !file) throw new Error("Add one video and one .srt or .vtt file.");
      const chunks = fromSrt(await captions.text());
      if (!chunks.length) throw new Error("No captions could be read from the subtitle file.");
      const media = await openVideo(file);
      const result = await compose([{ file, start: 0, end: media.duration, captions: chunks }], { width: media.width, height: media.height, progress });
      return done(file, "subtitled", result.blob, result.ext, `${chunks.length} captions`);
    },
  }),
];

type Item = Clip & { key: number; duration: number };

function Preview({ file, at }: { file: File; at: number }) {
  const url = useObjectUrl(file);
  return url ? <video src={`${url}#t=${at}`} muted controls preload="metadata" className="h-24 w-40 rounded-lg bg-black object-contain" /> : null;
}

function Timeline() {
  const [items, setItems] = useState<Item[]>([]);
  const [shape, setShape] = useState("first");
  const [mute, setMute] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [result, setResult] = useState<Output>();

  async function add(files: File[]) {
    setError("");
    setResult(undefined);
    remember(files, "timeline-editor");
    for (const file of files) {
      try {
        const { duration } = await openVideo(file);
        setItems((list) => [...list, { key: Math.random(), file, start: 0, end: Number(duration.toFixed(2)), duration, speed: 1, title: "" }]);
      } catch (e) {
        setError(`${file.name}: ${errorText(e)}`);
      }
    }
  }
  const change = (key: number, patch: Partial<Item>) => { setResult(undefined); setItems((list) => list.map((c) => (c.key === key ? { ...c, ...patch } : c))); };
  const move = (i: number, by: number) => setItems((list) => { const next = [...list]; [next[i], next[i + by]] = [next[i + by], next[i]]; return next; });
  const split = (c: Item) => setItems((list) => list.flatMap((x) => (x.key === c.key ? [{ ...x, end: (x.start + x.end) / 2 }, { ...x, key: Math.random(), start: (x.start + x.end) / 2, title: "" }] : [x])));
  const total = items.reduce((n, c) => n + Math.max(0, c.end - c.start) / (c.speed ?? 1), 0);

  async function render() {
    setError("");
    setResult(undefined);
    setStatus("Starting");
    try {
      const first = await openVideo(items[0].file);
      const [width, height] = shape === "first" ? [first.width, first.height] : shape.split("x").map(Number);
      const out = await compose(items, { width, height, mute, fit: shape === "first" ? "contain" : "cover", progress: setStatus });
      setResult({ name: `timeline.${out.ext}`, blob: out.blob });
    } catch (e) {
      setError(errorText(e));
    }
    setStatus("");
  }

  return (
    <div className="space-y-5">
      <DropZone kinds={["video"]} multiple title="Add clips to the timeline" compact={items.length > 0} onPick={add} />
      {items.length > 0 && (
        <>
          <div className="flex h-8 overflow-hidden rounded-lg border" aria-hidden>
            {items.map((c, i) => <div key={c.key} className="grid place-items-center border-r text-xs last:border-0" style={{ flexGrow: Math.max(0.1, (c.end - c.start) / (c.speed ?? 1)), background: `color-mix(in oklab, var(--brand) ${25 + (i % 3) * 18}%, transparent)` }}>{i + 1}</div>)}
          </div>
          <ol className="space-y-3">
            {items.map((c, i) => (
              <li key={c.key} className="card flex flex-wrap gap-4 p-3">
                <Preview file={c.file} at={c.start} />
                <div className="min-w-0 flex-1 space-y-2">
                  <p className="truncate text-sm font-medium">{i + 1}. {c.file.name} <span className="text-muted-foreground">({clock(c.duration)})</span></p>
                  <div className="flex flex-wrap gap-2 text-sm">
                    {(["start", "end"] as const).map((k) => <label key={k} className="flex items-center gap-1">{k}<input type="number" step={0.1} min={0} max={c.duration} className="input !w-24 !py-1" value={c[k]} onChange={(e) => change(c.key, { [k]: Math.min(c.duration, Math.max(0, Number(e.target.value))) })} /></label>)}
                    <label className="flex items-center gap-1">speed<select className="input !w-20 !py-1" value={c.speed} onChange={(e) => change(c.key, { speed: Number(e.target.value) })}>{[0.5, 1, 1.5, 2].map((s) => <option key={s} value={s}>{s}×</option>)}</select></label>
                  </div>
                  <input aria-label={`Title for clip ${i + 1}`} className="input !py-1 text-sm" placeholder="Title shown on this clip (optional)" value={c.title} onChange={(e) => change(c.key, { title: e.target.value })} />
                </div>
                <div className="flex items-start gap-1">
                  <button type="button" className="btn !p-1.5" aria-label="Move earlier" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp className="size-3.5" /></button>
                  <button type="button" className="btn !p-1.5" aria-label="Move later" disabled={i === items.length - 1} onClick={() => move(i, 1)}><ArrowDown className="size-3.5" /></button>
                  <button type="button" className="btn !px-2 !py-1 text-xs" onClick={() => split(c)}>Split</button>
                  <button type="button" className="btn !p-1.5" aria-label="Remove clip" onClick={() => setItems(items.filter((x) => x.key !== c.key))}><X className="size-3.5" /></button>
                </div>
              </li>
            ))}
          </ol>
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-sm">Frame
              <select className="input !w-auto" value={shape} onChange={(e) => setShape(e.target.value)}><option value="first">Match first clip</option><option value="1920x1080">16:9</option><option value="1080x1920">9:16</option><option value="1080x1080">1:1</option></select>
            </label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={mute} onChange={(e) => setMute(e.target.checked)} /> Mute</label>
            <button type="button" data-run className={shimmerButtonVariants()} disabled={Boolean(status) || total <= 0} onClick={render}>Render {clock(total)}</button>
          </div>
        </>
      )}
      {status && <Busy status={status} />}
      {error && <p role="alert" className="card p-4 text-destructive">{error}</p>}
      {result && <Outputs files={[result]} />}
    </div>
  );
}

export default { ...Object.fromEntries(specs), "timeline-editor": Timeline };
