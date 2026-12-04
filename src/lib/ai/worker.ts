/** Runs the models off the main thread so the page stays responsive. */
import { env, pipeline, RawImage } from "@huggingface/transformers";
import { asset } from "../site";
import { models, type Request } from "./models";

const url = (path: string) => new URL(asset(path), self.location.origin).href;
env.allowLocalModels = false;
// The WebAssembly engine is served by this site; only model weights come from Hugging Face.
env.backends.onnx.wasm!.wasmPaths = { mjs: url("/vendor/ort/ort-wasm-simd-threaded.asyncify.mjs"), wasm: url("/vendor/ort/ort-wasm-simd-threaded.asyncify.wasm") };

const loaded = new Map<string, Promise<any>>();
const say = (id: number, progress: string) => self.postMessage({ id, progress });

function load(id: number, task: any, name: keyof typeof models) {
  let model = loaded.get(name);
  if (!model) {
    const seen = new Map<string, [number, number]>();
    model = pipeline(task, models[name].id, {
      device: "wasm",
      dtype: "q8",
      progress_callback: (p: any) => {
        if (p.status !== "progress" || !p.total) return;
        seen.set(p.file, [p.loaded, p.total]);
        const [done, all] = [...seen.values()].reduce(([a, b], [x, y]) => [a + x, b + y], [0, 0]);
        say(id, `Fetching the model: ${(done / 1e6).toFixed(1)} of ${(all / 1e6).toFixed(1)} MB`);
      },
    });
    loaded.set(name, model);
    model.catch(() => loaded.delete(name));
  }
  return model;
}

async function run(id: number, request: Request) {
  if (request.task === "matte") {
    const segment = await load(id, "background-removal", request.model);
    say(id, "Finding the subject");
    const { data, width, height } = request.image;
    const output = await segment(new RawImage(data, width, height, 4).rgb());
    const cut = Array.isArray(output) ? output[0] : output;
    const mask = new Uint8Array(cut.width * cut.height);
    for (let i = 0; i < mask.length; i++) mask[i] = cut.data[i * cut.channels + cut.channels - 1];
    return { mask, width: cut.width, height: cut.height };
  }
  if (request.task === "upscale") {
    const upscale = await load(id, "image-to-image", request.model);
    const { data, width, height } = request.image;
    // Work in tiles with overlapping edges, which keeps memory steady and hides seams.
    const tile = 128;
    const edge = 8;
    const out = new Uint8ClampedArray(width * height * 16).fill(255);
    const columns = Math.ceil(width / tile);
    const rows = Math.ceil(height / tile);
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < columns; c++) {
        say(id, `Enlarging tile ${r * columns + c + 1} of ${rows * columns}`);
        const x0 = Math.max(0, c * tile - edge);
        const y0 = Math.max(0, r * tile - edge);
        const x1 = Math.min(width, (c + 1) * tile + edge);
        const y1 = Math.min(height, (r + 1) * tile + edge);
        const w = x1 - x0;
        const h = y1 - y0;
        const part = new Uint8ClampedArray(w * h * 3);
        for (let y = 0; y < h; y++)
          for (let x = 0; x < w; x++) for (let k = 0; k < 3; k++) part[(y * w + x) * 3 + k] = data[((y0 + y) * width + x0 + x) * 4 + k];
        const big = await upscale(new RawImage(part, w, h, 3));
        const left = c * tile * 2;
        const top = r * tile * 2;
        for (let y = top; y < Math.min(height * 2, top + tile * 2); y++)
          for (let x = left; x < Math.min(width * 2, left + tile * 2); x++) {
            const s = ((y - y0 * 2) * big.width + (x - x0 * 2)) * big.channels;
            const d = (y * width * 2 + x) * 4;
            for (let k = 0; k < 3; k++) out[d + k] = big.data[s + k];
          }
      }
    return { data: out, width: width * 2, height: height * 2 };
  }
  const transcribe = await load(id, "automatic-speech-recognition", request.model);
  say(id, "Listening");
  const seconds = request.audio.length / 16000;
  const result = await transcribe(request.audio, {
    chunk_length_s: 30,
    stride_length_s: 5,
    return_timestamps: true,
    language: request.language || undefined,
    task: request.translate ? "translate" : "transcribe",
  });
  const chunks = (result.chunks ?? []).map((c: any) => ({ text: String(c.text).trim(), start: c.timestamp[0] ?? 0, end: c.timestamp[1] ?? seconds })).filter((c: any) => c.text);
  return { text: String(result.text).trim(), chunks };
}

self.onmessage = async (e: MessageEvent<{ id: number; request: Request }>) => {
  const { id, request } = e.data;
  try {
    self.postMessage({ id, result: await run(id, request) });
  } catch (error) {
    self.postMessage({ id, error: error instanceof Error ? error.message : String(error) });
  }
};
