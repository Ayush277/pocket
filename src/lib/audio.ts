/** Sound held as raw samples, plus the processing the audio tools share. */
export type Pcm = { rate: number; channels: Float32Array[] };

export const duration = (p: Pcm) => p.channels[0].length / p.rate;

export async function decodeAudio(file: Blob, rate?: number): Promise<Pcm> {
  if (file.size > 300 * 1024 * 1024) throw new Error("Files up to 300 MB can be processed as audio.");
  const context = new OfflineAudioContext(1, 1, rate ?? 48000);
  let buffer: AudioBuffer;
  try {
    buffer = await context.decodeAudioData(await file.arrayBuffer());
  } catch {
    throw new Error("This browser could not decode any audio from the file.");
  }
  if (buffer.length / buffer.sampleRate > 3 * 3600) throw new Error("Recordings up to three hours can be processed.");
  return { rate: buffer.sampleRate, channels: Array.from({ length: Math.min(2, buffer.numberOfChannels) }, (_, i) => buffer.getChannelData(i).slice()) };
}

export const mono = (p: Pcm) => {
  if (p.channels.length === 1) return p.channels[0];
  const out = new Float32Array(p.channels[0].length);
  for (const c of p.channels) for (let i = 0; i < out.length; i++) out[i] += c[i] / p.channels.length;
  return out;
};

export const slice = (p: Pcm, start: number, end: number): Pcm => ({ rate: p.rate, channels: p.channels.map((c) => c.slice(Math.max(0, Math.round(start * p.rate)), Math.min(c.length, Math.round(end * p.rate)))) });

export function measure(p: Pcm) {
  let peak = 0;
  let sum = 0;
  let clipped = 0;
  for (const c of p.channels)
    for (let i = 0; i < c.length; i++) {
      const a = Math.abs(c[i]);
      if (a > peak) peak = a;
      if (a >= 0.999) clipped++;
      sum += c[i] * c[i];
    }
  const rms = Math.sqrt(sum / Math.max(1, p.channels.length * p.channels[0].length));
  const db = (x: number) => (x > 0 ? 20 * Math.log10(x) : -Infinity);
  return { peak: db(peak), rms: db(rms), clipped };
}

export function gain(p: Pcm, db: number): Pcm {
  const k = 10 ** (db / 20);
  return { rate: p.rate, channels: p.channels.map((c) => c.map((s) => Math.max(-1, Math.min(1, s * k)))) };
}

export const normalize = (p: Pcm, target = -1) => {
  const { peak } = measure(p);
  return Number.isFinite(peak) ? gain(p, target - peak) : p;
};

export function fade(p: Pcm, seconds: number, atStart: boolean, atEnd: boolean): Pcm {
  const n = Math.min(Math.round(seconds * p.rate), p.channels[0].length);
  for (const c of p.channels)
    for (let i = 0; i < n; i++) {
      if (atStart) c[i] *= i / n;
      if (atEnd) c[c.length - 1 - i] *= i / n;
    }
  return p;
}

/** Converts to another sample rate and channel count. */
export async function conform(p: Pcm, rate: number, count: number): Promise<Pcm> {
  if (p.rate === rate && p.channels.length === count) return p;
  const context = new OfflineAudioContext(count, Math.max(1, Math.ceil(duration(p) * rate)), rate);
  const buffer = toBuffer(p);
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.connect(context.destination);
  source.start();
  const out = await context.startRendering();
  return { rate, channels: Array.from({ length: count }, (_, i) => out.getChannelData(i)) };
}

export function toBuffer(p: Pcm) {
  const buffer = new AudioBuffer({ numberOfChannels: p.channels.length, length: Math.max(1, p.channels[0].length), sampleRate: p.rate });
  p.channels.forEach((c, i) => buffer.copyToChannel(c as Float32Array<ArrayBuffer>, i));
  return buffer;
}

export async function join(parts: Pcm[], crossfade = 0): Promise<Pcm> {
  const rate = parts[0].rate;
  const count = Math.max(...parts.map((p) => p.channels.length));
  const all = await Promise.all(parts.map((p) => conform(p, rate, count)));
  const overlap = all.map((p, i) => (i ? Math.min(Math.round(crossfade * rate), p.channels[0].length, all[i - 1].channels[0].length) : 0));
  const length = all.reduce((n, p, i) => n + p.channels[0].length - overlap[i], 0);
  const channels = Array.from({ length: count }, () => new Float32Array(length));
  let at = 0;
  all.forEach((p, i) => {
    at -= overlap[i];
    channels.forEach((out, k) => {
      const c = p.channels[k];
      for (let s = 0; s < c.length; s++) out[at + s] = s < overlap[i] ? out[at + s] * (1 - s / overlap[i]) + c[s] * (s / overlap[i]) : c[s];
    });
    at += p.channels[0].length;
  });
  return { rate, channels };
}

/** Finds stretches quieter than the threshold and cuts them down to a short pause. */
export function removeSilence(p: Pcm, thresholdDb: number, minimum: number, keep: number) {
  const m = mono(p);
  const block = Math.max(1, Math.round(p.rate * 0.02));
  const limit = 10 ** (thresholdDb / 20);
  const quiet: boolean[] = [];
  for (let i = 0; i < m.length; i += block) {
    let sum = 0;
    const end = Math.min(m.length, i + block);
    for (let s = i; s < end; s++) sum += m[s] * m[s];
    quiet.push(Math.sqrt(sum / (end - i)) < limit);
  }
  const ranges: [number, number][] = [];
  let from = 0;
  for (let b = 0; b < quiet.length; ) {
    if (!quiet[b]) {
      b++;
      continue;
    }
    let e = b;
    while (e < quiet.length && quiet[e]) e++;
    if (((e - b) * block) / p.rate >= minimum) {
      const half = Math.round((keep / 2) * p.rate);
      const cutStart = Math.min(m.length, b * block + half);
      const cutEnd = Math.min(m.length, e * block) - half;
      if (cutEnd > cutStart) {
        ranges.push([from, cutStart]);
        from = cutEnd;
      }
    }
    b = e;
  }
  ranges.push([from, m.length]);
  const length = ranges.reduce((n, [a, b]) => n + b - a, 0);
  const channels = p.channels.map((c) => {
    const out = new Float32Array(length);
    let at = 0;
    for (const [a, b] of ranges) {
      out.set(c.subarray(a, b), at);
      at += b - a;
    }
    return out;
  });
  return { audio: { rate: p.rate, channels }, removed: (m.length - length) / p.rate };
}

/** In place radix-2 fast Fourier transform. */
export function fft(re: Float32Array, im: Float32Array, inverse = false) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let size = 2; size <= n; size <<= 1) {
    const angle = ((inverse ? 2 : -2) * Math.PI) / size;
    const wr = Math.cos(angle);
    const wi = Math.sin(angle);
    for (let start = 0; start < n; start += size) {
      let cr = 1;
      let ci = 0;
      for (let k = 0; k < size / 2; k++) {
        const a = start + k;
        const b = a + size / 2;
        const tr = re[b] * cr - im[b] * ci;
        const ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr;
        im[b] = im[a] - ti;
        re[a] += tr;
        im[a] += ti;
        [cr, ci] = [cr * wr - ci * wi, cr * wi + ci * wr];
      }
    }
  }
  if (inverse)
    for (let i = 0; i < n; i++) {
      re[i] /= n;
      im[i] /= n;
    }
}

const hann = (n: number) => Float32Array.from({ length: n }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n));
const pause = () => new Promise((r) => setTimeout(r));

/** Spectral gating: the quietest moments describe the noise, which is then turned down in every frame. */
export async function reduceNoise(p: Pcm, strength: number, progress: (m: string) => void): Promise<Pcm> {
  const size = 2048;
  const hop = size / 4;
  const window = hann(size);
  const total = p.channels[0].length;
  if (total < size * 4) throw new Error("The recording is too short to measure its noise.");
  const m = mono(p);
  const frames: [number, number][] = [];
  for (let at = 0; at + size <= total; at += hop) {
    let e = 0;
    for (let i = 0; i < size; i++) e += m[at + i] ** 2;
    if (e > 1e-9) frames.push([e, at]);
  }
  if (!frames.length) return p;
  frames.sort((a, b) => a[0] - b[0]);
  const quiet = frames.slice(0, Math.max(4, Math.floor(frames.length * 0.1)));
  const noise = new Float32Array(size);
  const re = new Float32Array(size);
  const im = new Float32Array(size);
  for (const [, at] of quiet) {
    for (let i = 0; i < size; i++) (re[i] = m[at + i] * window[i]), (im[i] = 0);
    fft(re, im);
    for (let i = 0; i < size; i++) noise[i] += Math.hypot(re[i], im[i]) / quiet.length;
  }
  const floor = 1 - Math.min(0.97, strength / 100);
  const channels: Float32Array[] = [];
  for (const [n, channel] of p.channels.entries()) {
    const out = new Float32Array(total);
    const weight = new Float32Array(total);
    const previous = new Float32Array(size).fill(1);
    let frame = 0;
    for (let at = -size + hop; at < total; at += hop, frame++) {
      for (let i = 0; i < size; i++) (re[i] = (channel[at + i] ?? 0) * window[i]), (im[i] = 0);
      fft(re, im);
      for (let i = 0; i < size; i++) {
        const magnitude = Math.hypot(re[i], im[i]);
        const wanted = Math.max(floor, magnitude > 0 ? 1 - (noise[i] * 1.8) / magnitude : floor);
        // Let gains open quickly and close gently, which avoids warbling.
        previous[i] = wanted > previous[i] ? wanted : previous[i] * 0.6 + wanted * 0.4;
        re[i] *= previous[i];
        im[i] *= previous[i];
      }
      fft(re, im, true);
      for (let i = 0; i < size; i++) {
        const s = at + i;
        if (s < 0 || s >= total) continue;
        out[s] += re[i] * window[i];
        weight[s] += window[i] ** 2;
      }
      if (frame % 600 === 599) {
        progress(`Cleaning channel ${n + 1}: ${Math.round((Math.max(0, at) / total) * 100)}%`);
        await pause();
      }
    }
    for (let i = 0; i < total; i++) out[i] = weight[i] > 1e-6 ? out[i] / weight[i] : 0;
    channels.push(out);
  }
  return { rate: p.rate, channels };
}

/** Changes speed without changing pitch, by overlap-adding the best matching slices (WSOLA). */
export function stretch(p: Pcm, speed: number): Pcm {
  if (Math.abs(speed - 1) < 0.001) return p;
  const size = Math.round(p.rate * 0.05);
  const hop = size >> 1;
  const search = Math.round(p.rate * 0.012);
  const total = p.channels[0].length;
  const length = Math.max(1, Math.round(total / speed));
  const window = hann(size);
  const guide = mono(p);
  const offsets: number[] = [];
  let previous = 0;
  for (let out = 0; out < length; out += hop) {
    const ideal = Math.round(out * speed);
    let best = ideal;
    if (out) {
      const target = previous + hop;
      let score = -Infinity;
      for (let c = Math.max(0, ideal - search); c <= ideal + search; c += 4) {
        let s = 0;
        for (let i = 0; i < hop; i += 4) s += (guide[c + i] ?? 0) * (guide[target + i] ?? 0);
        if (s > score) (score = s), (best = c);
      }
    }
    offsets.push(best);
    previous = best;
  }
  return {
    rate: p.rate,
    channels: p.channels.map((c) => {
      const result = new Float32Array(length);
      const weight = new Float32Array(length);
      offsets.forEach((from, n) => {
        const out = n * hop;
        for (let i = 0; i < size && out + i < length; i++) {
          result[out + i] += (c[from + i] ?? 0) * window[i];
          weight[out + i] += window[i];
        }
      });
      for (let i = 0; i < length; i++) if (weight[i] > 1e-3) result[i] /= weight[i];
      return result;
    }),
  };
}

export function wav(p: Pcm) {
  const channels = p.channels.length;
  const frames = p.channels[0].length;
  const view = new DataView(new ArrayBuffer(44 + frames * channels * 2));
  const text = (at: number, s: string) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  text(0, "RIFF");
  view.setUint32(4, 36 + frames * channels * 2, true);
  text(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, p.rate, true);
  view.setUint32(28, p.rate * channels * 2, true);
  view.setUint16(32, channels * 2, true);
  view.setUint16(34, 16, true);
  text(36, "data");
  view.setUint32(40, frames * channels * 2, true);
  let at = 44;
  for (let i = 0; i < frames; i++)
    for (let c = 0; c < channels; c++, at += 2) {
      const s = Math.max(-1, Math.min(1, p.channels[c][i]));
      view.setInt16(at, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    }
  return new Blob([view.buffer], { type: "audio/wav" });
}
