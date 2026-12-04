/** Video and audio encoding with the browser's own WebCodecs, through Mediabunny. */
import {
  ALL_FORMATS, AudioBufferSource, BlobSource, BufferTarget, CanvasSink, CanvasSource, canEncodeAudio, Conversion, FlacOutputFormat,
  getFirstEncodableAudioCodec, getFirstEncodableVideoCodec, Input, MkvOutputFormat, MovOutputFormat, Mp3OutputFormat, Mp4OutputFormat, OggOutputFormat, Output,
  QUALITY_HIGH, WebMOutputFormat, type AudioCodec, type ConversionAudioOptions, type ConversionVideoOptions, type OutputFormat,
} from "mediabunny";
// Static on purpose: loading this lazily bundles a second copy of mediabunny that never sees the encoder.
import { registerMp3Encoder } from "@mediabunny/mp3-encoder";
import { conform, decodeAudio, slice, stretch, toBuffer, wav, type Pcm } from "./audio";
import type { Chunk } from "./ai/models";
import { bytesBlob } from "./files";

function ready() {
  if (!("VideoEncoder" in window)) throw new Error("This browser cannot encode video. Use a recent Chrome, Edge, Safari or Firefox.");
}

export async function openMedia(file: Blob) {
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  try {
    const video = await input.getPrimaryVideoTrack();
    const audio = await input.getPrimaryAudioTrack();
    const duration = await input.computeDuration();
    const width = video ? await video.getDisplayWidth() : 0;
    const height = video ? await video.getDisplayHeight() : 0;
    return { input, video, audio, duration, width, height };
  } catch {
    throw new Error("This media file could not be read. MP4, MOV, WebM and MKV are supported.");
  }
}

export async function openVideo(file: Blob) {
  ready();
  const media = await openMedia(file);
  if (!media.video) throw new Error("This file has no video track.");
  if (!(await media.video.canDecode())) throw new Error("This browser cannot decode that video codec.");
  return { ...media, video: media.video };
}

export type Container = "mp4" | "webm" | "mov" | "mkv";
const containers: Record<Container, () => OutputFormat> = { mp4: () => new Mp4OutputFormat(), webm: () => new WebMOutputFormat(), mov: () => new MovOutputFormat(), mkv: () => new MkvOutputFormat() };
export const videoMime: Record<Container, string> = { mp4: "video/mp4", webm: "video/webm", mov: "video/quicktime", mkv: "video/x-matroska" };

export async function convert(file: Blob, options: { to: Container; video?: ConversionVideoOptions; audio?: ConversionAudioOptions; trim?: { start?: number; end?: number }; progress: (m: string) => void }) {
  const { input } = await openVideo(file);
  const output = new Output({ format: containers[options.to](), target: new BufferTarget() });
  const conversion = await Conversion.init({ input, output, video: options.video, audio: options.audio, trim: options.trim, showWarnings: false });
  const lost = conversion.discardedTracks.find((t) => t.reason !== "discarded_by_user" && t.track.type === "video");
  if (!conversion.isValid || lost) throw new Error(`This browser cannot write ${options.to.toUpperCase()} from this video. Try another format.`);
  const silent = conversion.discardedTracks.some((t) => t.reason !== "discarded_by_user" && t.track.type === "audio");
  conversion.onProgress = (p) => options.progress(`Encoding ${Math.round(p * 100)}%`);
  await conversion.execute();
  return { blob: bytesBlob(new Uint8Array(output.target.buffer!), videoMime[options.to]), silent };
}

export type Clip = { file: File; start: number; end: number; speed?: number; title?: string; captions?: Chunk[] };
export type ComposeOptions = { width: number; height: number; fps?: number; fit?: "contain" | "cover"; mute?: boolean; progress: (m: string) => void };

function label(ctx: CanvasRenderingContext2D, text: string, y: number, size: number) {
  ctx.font = `600 ${size}px system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const width = ctx.canvas.width * 0.9;
  const rows = [""];
  for (const word of text.split(/\s+/)) {
    const next = rows.at(-1) ? `${rows.at(-1)} ${word}` : word;
    if (ctx.measureText(next).width <= width || !rows.at(-1)) rows[rows.length - 1] = next;
    else rows.push(word);
  }
  rows.forEach((row, i) => {
    const at = y - (rows.length - 1 - i) * size * 1.3;
    const w = ctx.measureText(row).width + size * 0.8;
    ctx.fillStyle = "rgba(0,0,0,0.65)";
    ctx.fillRect(ctx.canvas.width / 2 - w / 2, at - size * 0.65, w, size * 1.3);
    ctx.fillStyle = "#fff";
    ctx.fillText(row, ctx.canvas.width / 2, at, width);
  });
}

/** Renders clips one after another into a new file: used for merging, speed changes, timelines and captions. */
export async function compose(clips: Clip[], { width, height, fps = 30, fit = "contain", mute, progress }: ComposeOptions) {
  ready();
  const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);
  const canvas = document.createElement("canvas");
  canvas.width = even(width);
  canvas.height = even(height);
  const ctx = canvas.getContext("2d")!;
  let to: Container = "mp4";
  let codec = await getFirstEncodableVideoCodec(["avc"], { width: canvas.width, height: canvas.height });
  if (!codec) (to = "webm"), (codec = await getFirstEncodableVideoCodec(["vp9", "vp8", "av1"], { width: canvas.width, height: canvas.height }));
  if (!codec) throw new Error("This browser has no video encoder for this size.");
  const opened = await Promise.all(clips.map((c) => openVideo(c.file)));
  const output = new Output({ format: containers[to](), target: new BufferTarget() });
  const video = new CanvasSource(canvas, { codec, bitrate: QUALITY_HIGH });
  output.addVideoTrack(video, { frameRate: fps });
  let sound: AudioBufferSource | undefined;
  if (!mute && opened.some((m) => m.audio)) {
    const audioCodec = await getFirstEncodableAudioCodec(to === "mp4" ? ["aac", "opus"] : ["opus"], { numberOfChannels: 2, sampleRate: 48000 });
    if (audioCodec) {
      sound = new AudioBufferSource({ codec: audioCodec, bitrate: 160_000 });
      output.addAudioTrack(sound);
    }
  }
  await output.start();

  const lengths = clips.map((c, i) => Math.max(0, (Math.min(c.end || opened[i].duration, opened[i].duration) - c.start) / (c.speed ?? 1)));
  const total = Math.round(lengths.reduce((a, b) => a + b, 0) * fps);
  if (!total) throw new Error("The clips are empty. Check the start and end times.");
  let written = 0;
  for (const [i, clip] of clips.entries()) {
    const media = opened[i];
    const speed = clip.speed ?? 1;
    const frames = Math.round(lengths[i] * fps);
    if (!frames) continue;
    if (sound) {
      const samples = Math.round((frames / fps) * 48000);
      const track: Pcm = { rate: 48000, channels: [new Float32Array(samples), new Float32Array(samples)] };
      if (media.audio) {
        progress(`Preparing sound for clip ${i + 1}`);
        const decoded = await decodeAudio(clip.file, 48000).catch(() => undefined);
        if (decoded) {
          const part = await conform(stretch(slice(decoded, clip.start, clip.start + frames / fps * speed), speed), 48000, 2);
          track.channels.forEach((c, k) => c.set(part.channels[k].subarray(0, samples)));
        }
      }
      await sound.add(toBuffer(track));
    }
    const first = await media.video.getFirstTimestamp();
    const sink = new CanvasSink(media.video, { poolSize: 2 });
    const times = Array.from({ length: frames }, (_, n) => first + clip.start + (n / fps) * speed);
    let n = 0;
    for await (const frame of sink.canvasesAtTimestamps(times)) {
      if (frame) {
        const source = frame.canvas;
        const scale = (fit === "cover" ? Math.max : Math.min)(canvas.width / source.width, canvas.height / source.height);
        ctx.fillStyle = "#000";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(source, (canvas.width - source.width * scale) / 2, (canvas.height - source.height * scale) / 2, source.width * scale, source.height * scale);
      }
      const at = clip.start + (n / fps) * speed;
      const size = Math.max(16, Math.min(canvas.width, canvas.height) * 0.055);
      if (clip.title) label(ctx, clip.title, size * 1.8, size);
      const caption = clip.captions?.find((c) => at >= c.start && at < c.end);
      if (caption) label(ctx, caption.text, canvas.height - size * 1.6, size);
      await video.add(written / fps, 1 / fps);
      n++;
      written++;
      if (n % 15 === 0) progress(`Rendering ${Math.round((written / total) * 100)}%`);
    }
  }
  await output.finalize();
  return { blob: bytesBlob(new Uint8Array(output.target.buffer!), videoMime[to]), ext: to, seconds: written / fps };
}

/** Frames at the given times, as canvases. */
export async function* framesAt(file: Blob, times: number[], maxWidth?: number) {
  const media = await openVideo(file);
  const first = await media.video.getFirstTimestamp();
  const sink = new CanvasSink(media.video, maxWidth && maxWidth < media.width ? { width: maxWidth, poolSize: 1 } : { poolSize: 1 });
  let i = 0;
  for await (const frame of sink.canvasesAtTimestamps(times.map((t) => first + t))) {
    if (frame) yield { canvas: frame.canvas as HTMLCanvasElement, time: times[i] };
    i++;
  }
}

export const audioFormats: [string, string][] = [["mp3", "MP3"], ["wav", "WAV (uncompressed)"], ["ogg", "Ogg Opus"], ["m4a", "M4A (AAC)"], ["flac", "FLAC (lossless)"]];

export async function encodeAudio(pcm: Pcm, format: string, kbps = 160): Promise<Blob> {
  if (format === "wav") return wav(pcm);
  const kinds: Record<string, [AudioCodec, () => OutputFormat, string]> = {
    mp3: ["mp3", () => new Mp3OutputFormat(), "audio/mpeg"],
    ogg: ["opus", () => new OggOutputFormat(), "audio/ogg"],
    m4a: ["aac", () => new Mp4OutputFormat(), "audio/mp4"],
    flac: ["flac", () => new FlacOutputFormat(), "audio/flac"],
  };
  const [codec, container, mime] = kinds[format];
  if (format === "mp3" && !(await canEncodeAudio("mp3"))) registerMp3Encoder();
  const rate = format === "ogg" ? 48000 : format === "mp3" && ![32000, 44100, 48000].includes(pcm.rate) ? 44100 : pcm.rate;
  const audio = await conform(pcm, rate, pcm.channels.length);
  if (!(await canEncodeAudio(codec, { numberOfChannels: audio.channels.length, sampleRate: rate, bitrate: kbps * 1000 })))
    throw new Error(`This browser cannot write ${format.toUpperCase()}. Choose MP3 or WAV.`);
  const output = new Output({ format: container(), target: new BufferTarget() });
  const source = new AudioBufferSource(format === "flac" ? { codec } : { codec, bitrate: kbps * 1000 });
  output.addAudioTrack(source);
  await output.start();
  // Feed in short pieces so the encoder is not handed hours of sound at once.
  const step = rate * 10;
  for (let at = 0; at < audio.channels[0].length; at += step) await source.add(toBuffer({ rate, channels: audio.channels.map((c) => c.subarray(at, at + step)) }));
  await output.finalize();
  return bytesBlob(new Uint8Array(output.target.buffer!), mime);
}
