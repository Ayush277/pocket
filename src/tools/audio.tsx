"use client";

import { useState } from "react";
import { InkCheckbox } from "@/components/relic/ink-checkbox";
import { shimmerButtonVariants } from "@/components/relic/shimmer-button";
import { DropZone } from "@/components/tool/DropZone";
import { Busy, type Option } from "@/components/tool/Runner";
import { ReportTable } from "@/components/tool/Table";
import { errorText, Field, Outputs } from "@/components/tool/ui";
import { toSrt, toVtt } from "@/lib/ai/captions";
import { models } from "@/lib/ai/models";
import { conform, decodeAudio, duration, fade, fft, gain, join, measure, mono, normalize, reduceNoise, removeSilence, slice, type Pcm } from "@/lib/audio";
import { encode, makeCanvas } from "@/lib/canvas";
import { baseName, formatBytes, textBlob, type Output } from "@/lib/files";
import { remember } from "@/lib/recent";
import { audioFormats, encodeAudio, openMedia } from "@/lib/video";
import { define } from "./define";
import { speechFields, transcribe } from "./speech";

const one = { kinds: ["audio", "video"], title: "Drop an audio or video file" };
const formatField: Option = { key: "format", label: "Save as", type: "select", value: "mp3", options: audioFormats };
const kbps: Option = { key: "kbps", label: "Bitrate (lossy formats)", type: "select", value: "160", options: [["64", "64 kbps"], ["96", "96 kbps"], ["128", "128 kbps"], ["160", "160 kbps"], ["192", "192 kbps"], ["320", "320 kbps"]] };
const clock = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, "0")}`;
const db = (n: number) => (Number.isFinite(n) ? `${n.toFixed(1)} dBFS` : "Silent");

async function save(file: File, suffix: string, pcm: Pcm, format: string, rate: unknown, note?: string) {
  const blob = await encodeAudio(pcm, format, Number(rate) || 160);
  return { files: [{ name: `${baseName(file.name)}-${suffix}.${format}`, blob }], note: note ?? `${clock(duration(pcm))} · ${formatBytes(blob.size)}` };
}

async function waveform(pcm: Pcm, width: number, height: number, color: string, background: string) {
  const { canvas, ctx } = makeCanvas(width, height);
  if (background !== "transparent") {
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, width, height);
  }
  const m = mono(pcm);
  const per = m.length / width;
  ctx.fillStyle = color;
  for (let x = 0; x < width; x++) {
    let low = 0;
    let high = 0;
    for (let i = Math.floor(x * per); i < Math.floor((x + 1) * per); i++) {
      if (m[i] < low) low = m[i];
      if (m[i] > high) high = m[i];
    }
    ctx.fillRect(x, ((1 - high) * height) / 2, 1, Math.max(1, ((high - low) * height) / 2));
  }
  return encode(canvas, "image/png");
}

async function spectrogram(pcm: Pcm) {
  const size = 1024;
  const m = mono(pcm);
  const width = Math.min(1600, Math.max(1, Math.floor(m.length / 256)));
  const height = size / 2;
  const { canvas, ctx } = makeCanvas(width + 60, height);
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, canvas.width, height);
  const image = ctx.createImageData(width, height);
  const re = new Float32Array(size);
  const im = new Float32Array(size);
  for (let x = 0; x < width; x++) {
    const at = Math.floor((x / width) * Math.max(0, m.length - size));
    for (let i = 0; i < size; i++) {
      re[i] = (m[at + i] ?? 0) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size));
      im[i] = 0;
    }
    fft(re, im);
    for (let bin = 0; bin < height; bin++) {
      const level = Math.min(1, Math.max(0, (20 * Math.log10(Math.hypot(re[bin], im[bin]) / (size / 4) + 1e-9) + 100) / 90));
      const o = ((height - 1 - bin) * width + x) * 4;
      image.data.set([Math.min(255, level * 420), Math.max(0, level * 330 - 110), level < 0.5 ? level * 300 : Math.max(0, (level - 0.75) * 900), 255], o);
    }
    if (x % 200 === 199) await new Promise((r) => setTimeout(r));
  }
  ctx.putImageData(image, 0, 0);
  ctx.fillStyle = "#bbb";
  ctx.font = "12px system-ui";
  for (let khz = 0; khz <= pcm.rate / 2000; khz += 4) ctx.fillText(`${khz} kHz`, width + 6, Math.min(height - 4, Math.max(12, height - (khz / (pcm.rate / 2000)) * height + 4)));
  return encode(canvas, "image/png");
}

const specs = [
  define({
    slug: "audio-trimmer",
    files: one,
    action: "Trim",
    fields: [
      { key: "start", label: "Start (seconds)", type: "number", value: 0, min: 0, step: 0.1 },
      { key: "end", label: "End (seconds, 0 is the end)", type: "number", value: 0, min: 0, step: 0.1 },
      { key: "fade", label: "Fade in and out (seconds)", type: "number", value: 0, min: 0, step: 0.1 },
      { ...formatField, value: "wav" },
    ],
    async run({ files: [file], values }) {
      const audio = await decodeAudio(file);
      const length = duration(audio);
      const start = Math.max(0, Number(values.start) || 0);
      const end = Math.min(length, Number(values.end) || length);
      if (start >= end) throw new Error(`Choose a start before the end. The file is ${length.toFixed(1)} seconds long.`);
      return save(file, "trimmed", fade(slice(audio, start, end), Math.max(0, Number(values.fade) || 0), true, true), String(values.format), 192, `${(end - start).toFixed(1)} of ${length.toFixed(1)} seconds`);
    },
  }),
  define({
    slug: "audio-converter",
    files: { kinds: ["audio", "video"], multiple: true, title: "Drop audio files" },
    action: "Convert",
    fields: [formatField, kbps],
    async run({ files, values, progress }) {
      const out: Output[] = [];
      for (const [i, file] of files.entries()) {
        progress(`File ${i + 1} of ${files.length}`);
        out.push({ name: `${baseName(file.name)}.${values.format}`, blob: await encodeAudio(await decodeAudio(file), String(values.format), Number(values.kbps)) });
      }
      return { files: out };
    },
  }),
  define({
    slug: "audio-compressor",
    files: one,
    action: "Compress",
    fields: [{ ...kbps, label: "Bitrate", value: "96" }, { key: "mono", label: "Mix down to mono", type: "checkbox", value: false }],
    async run({ files: [file], values }) {
      let pcm = await decodeAudio(file);
      if (values.mono) pcm = { rate: pcm.rate, channels: [mono(pcm)] };
      const result = await save(file, "small", pcm, "mp3", values.kbps);
      return { ...result, note: `${formatBytes(file.size)} → ${formatBytes(result.files[0].blob.size)}${result.files[0].blob.size >= file.size ? " (not smaller: keep your original)" : ""}` };
    },
  }),
  define({
    slug: "audio-merger",
    files: { kinds: ["audio", "video"], multiple: true, min: 2, title: "Drop recordings, in order" },
    action: "Merge",
    fields: [{ key: "cross", label: "Crossfade (seconds)", type: "number", value: 0, min: 0, max: 10, step: 0.1 }, formatField, kbps],
    async run({ files, values, progress }) {
      const parts = [];
      for (const [i, f] of files.entries()) {
        progress(`Reading ${i + 1} of ${files.length}`);
        parts.push(await decodeAudio(f));
      }
      return save(files[0], "merged", await join(parts, Math.max(0, Number(values.cross) || 0)), String(values.format), values.kbps);
    },
  }),
  define({
    slug: "volume-adjuster",
    files: one,
    action: "Apply",
    fields: [{ key: "mode", label: "Change", type: "select", value: "normalize", options: [["normalize", "Normalise the loudest peak to -1 dB"], ["gain", "Add or remove gain"]] }, { key: "gain", label: "Gain (dB)", type: "range", value: 6, min: -30, max: 30 }, formatField],
    async run({ files: [file], values }) {
      const before = await decodeAudio(file);
      const after = values.mode === "normalize" ? normalize(before) : gain(before, Number(values.gain));
      return save(file, "volume", after, String(values.format), 192, `Peak ${db(measure(before).peak)} → ${db(measure(after).peak)}`);
    },
  }),
  define({
    slug: "silence-remover",
    files: one,
    action: "Remove silence",
    fields: [
      { key: "threshold", label: "Silence below (dB)", type: "range", value: -40, min: -70, max: -20 },
      { key: "minimum", label: "Only pauses longer than (seconds)", type: "number", value: 0.6, min: 0.1, step: 0.1 },
      { key: "keep", label: "Leave this much pause (seconds)", type: "number", value: 0.25, min: 0, step: 0.05 },
      formatField,
    ],
    async run({ files: [file], values }) {
      const result = removeSilence(await decodeAudio(file), Number(values.threshold), Math.max(0.1, Number(values.minimum) || 0.6), Math.max(0, Number(values.keep) || 0));
      return save(file, "tight", result.audio, String(values.format), 160, `Removed ${result.removed.toFixed(1)} seconds`);
    },
  }),
  define({
    slug: "noise-reduction",
    files: one,
    action: "Reduce noise",
    fields: [{ key: "strength", label: "Strength", type: "range", value: 75, min: 10, max: 97 }, formatField],
    note: "Works on steady noise such as hiss, hum and fans, learned from the quietest moments. It cannot remove other voices or sudden sounds.",
    async run({ files: [file], values, progress }) {
      return save(file, "clean", await reduceNoise(await decodeAudio(file), Number(values.strength), progress), String(values.format), 192);
    },
  }),
  define({
    slug: "speech-to-text",
    files: one,
    action: "Transcribe",
    fields: speechFields,
    note: `Runs on this device with OpenAI's Whisper (${models["whisper-tiny"].license}). The model is downloaded from Hugging Face on first use. Check the text: recognition makes mistakes.`,
    async run({ files: [file], values, progress }) {
      const { text, chunks } = await transcribe(file, values, progress);
      if (!text) throw new Error("No speech was found.");
      const name = baseName(file.name);
      return { files: [{ name: `${name}.txt`, blob: textBlob(text) }, { name: `${name}.srt`, blob: textBlob(toSrt(chunks)) }, { name: `${name}.vtt`, blob: textBlob(toVtt(chunks), "text/vtt") }], text, textName: `${name}.txt` };
    },
  }),
  define({
    slug: "audio-inspector",
    files: one,
    action: "Inspect",
    async run({ files: [file] }) {
      const pcm = await decodeAudio(file);
      const level = measure(pcm);
      const meta = await openMedia(file).catch(() => undefined);
      const rows: (string | number)[][] = [["File", file.name], ["Size", formatBytes(file.size)], ["Duration", clock(duration(pcm))], ["Channels", pcm.channels.length === 2 ? "Stereo" : "Mono"], ["Peak level", db(level.peak)], ["Average level (RMS)", db(level.rms)], ["Clipped samples", level.clipped]];
      if (meta?.audio) rows.push(["Codec", String(await meta.audio.getCodec())], ["Sample rate", `${await meta.audio.getSampleRate()} Hz`], ["Bitrate", `${Math.round((file.size * 8) / meta.duration / 1000)} kbps overall`]);
      return { node: <ReportTable head={["Property", "Value"]} rows={rows} /> };
    },
  }),
  define({
    slug: "waveform-image",
    files: one,
    action: "Draw",
    fields: [
      { key: "width", label: "Width", type: "number", value: 1600, min: 200, max: 4000 },
      { key: "height", label: "Height", type: "number", value: 400, min: 80, max: 1200 },
      { key: "color", label: "Wave colour", type: "color", value: "#e5533d" },
      { key: "background", label: "Background", type: "color", value: "#0a0a0a" },
      { key: "clear", label: "Transparent background", type: "checkbox", value: false },
    ],
    async run({ files: [file], values }) {
      const size = (v: unknown, max: number) => Math.min(max, Math.max(80, Number(v) || 400));
      const blob = await waveform(await decodeAudio(file), size(values.width, 4000), size(values.height, 1200), String(values.color), values.clear ? "transparent" : String(values.background));
      return { files: [{ name: `${baseName(file.name)}-waveform.png`, blob }] };
    },
  }),
  define({
    slug: "spectrogram",
    files: one,
    action: "Draw",
    async run({ files: [file] }) {
      return { files: [{ name: `${baseName(file.name)}-spectrogram.png`, blob: await spectrogram(await decodeAudio(file)) }], note: "Time runs left to right, pitch bottom to top, brighter is louder." };
    },
  }),
];

function Slot({ label, file, set }: { label: string; file?: File; set: (f?: File) => void }) {
  return (
    <Field label={label}>
      <input type="file" accept="audio/*,video/*" className="input" onChange={(e) => set(e.target.files?.[0])} />
      {file && <span className="text-sm text-muted-foreground">{formatBytes(file.size)}</span>}
    </Field>
  );
}

function Podcast() {
  const [episode, setEpisode] = useState<File>();
  const [intro, setIntro] = useState<File>();
  const [outro, setOutro] = useState<File>();
  const [music, setMusic] = useState<File>();
  const [silence, setSilence] = useState(true);
  const [denoise, setDenoise] = useState(false);
  const [level, setLevel] = useState(true);
  const [bed, setBed] = useState(-22);
  const [cross, setCross] = useState(1);
  const [format, setFormat] = useState("mp3");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [result, setResult] = useState<Output>();
  const [note, setNote] = useState("");

  async function build() {
    setError("");
    setResult(undefined);
    try {
      setStatus("Reading the episode");
      let main = await decodeAudio(episode!, 48000);
      let removed = 0;
      if (denoise) main = await reduceNoise(main, 70, setStatus);
      if (silence) {
        setStatus("Tightening pauses");
        const r = removeSilence(main, -42, 0.9, 0.35);
        main = r.audio;
        removed = r.removed;
      }
      if (level) main = normalize(main, -1.5);
      if (music) {
        setStatus("Mixing the music bed");
        const source = await conform(await decodeAudio(music, 48000), main.rate, main.channels.length);
        const quiet = gain(level ? normalize(source) : source, bed);
        main = { rate: main.rate, channels: main.channels.map((c, k) => c.map((s, i) => Math.max(-1, Math.min(1, s + quiet.channels[k][i % quiet.channels[k].length])))) };
        fade(main, 1.5, true, true);
      }
      const parts = [main];
      for (const [file, first] of [[intro, true], [outro, false]] as const) {
        if (!file) continue;
        setStatus(`Adding the ${first ? "intro" : "outro"}`);
        const p = await decodeAudio(file, 48000);
        parts[first ? "unshift" : "push"](level ? normalize(p, -1.5) : p);
      }
      const all = await join(parts, Math.max(0, cross));
      setStatus("Encoding");
      setResult({ name: `${baseName(episode!.name)}-episode.${format}`, blob: await encodeAudio(all, format, 160) });
      setNote(`${clock(duration(all))}${removed ? ` · ${removed.toFixed(1)} seconds of silence removed` : ""}`);
    } catch (e) {
      setError(errorText(e));
    }
    setStatus("");
  }

  return (
    <div className="space-y-5">
      <DropZone kinds={["audio", "video"]} title="Drop the episode recording" compact={Boolean(episode)} onPick={([f]) => { setEpisode(f); setResult(undefined); remember([f], "podcast-editor"); }} />
      {episode && <p className="card p-3 text-sm">Episode: {episode.name}</p>}
      <div className="grid gap-4 sm:grid-cols-3">
        <Slot label="Intro (optional)" file={intro} set={setIntro} />
        <Slot label="Outro (optional)" file={outro} set={setOutro} />
        <Slot label="Music under the talk (optional)" file={music} set={setMusic} />
      </div>
      <div className="flex flex-wrap gap-5">
        <InkCheckbox label="Shorten long pauses" checked={silence} onCheckedChange={setSilence} />
        <InkCheckbox label="Reduce steady noise" checked={denoise} onCheckedChange={setDenoise} />
        <InkCheckbox label="Even out the volume" checked={level} onCheckedChange={setLevel} />
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label={`Music level: ${bed} dB`}><input type="range" className="w-full" min={-40} max={-8} value={bed} onChange={(e) => setBed(Number(e.target.value))} /></Field>
        <Field label="Crossfade (seconds)"><input type="number" className="input" min={0} max={8} step={0.5} value={cross} onChange={(e) => setCross(Number(e.target.value))} /></Field>
        <Field label="Save as"><select className="input" value={format} onChange={(e) => setFormat(e.target.value)}>{audioFormats.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
      </div>
      <button type="button" data-run className={shimmerButtonVariants({ size: "lg" })} disabled={!episode || Boolean(status)} onClick={build}>Build episode</button>
      {status && <Busy status={status} />}
      {error && <p role="alert" className="card p-4 text-destructive">{error}</p>}
      {result && <Outputs files={[result]} note={note} />}
    </div>
  );
}

export default { ...Object.fromEntries(specs), "podcast-editor": Podcast };
