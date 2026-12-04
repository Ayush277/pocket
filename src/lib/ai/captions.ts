import type { Chunk } from "./models";

const stamp = (s: number, mark: string) => {
  const ms = Math.max(0, Math.round(s * 1000));
  const pad = (n: number, w = 2) => String(n).padStart(w, "0");
  return `${pad(Math.floor(ms / 3600000))}:${pad(Math.floor(ms / 60000) % 60)}:${pad(Math.floor(ms / 1000) % 60)}${mark}${pad(ms % 1000, 3)}`;
};

export const toSrt = (chunks: Chunk[]) => chunks.map((c, i) => `${i + 1}\n${stamp(c.start, ",")} --> ${stamp(c.end, ",")}\n${c.text}\n`).join("\n");
export const toVtt = (chunks: Chunk[]) => `WEBVTT\n\n${chunks.map((c) => `${stamp(c.start, ".")} --> ${stamp(c.end, ".")}\n${c.text}\n`).join("\n")}`;

export function fromSrt(text: string): Chunk[] {
  const seconds = (t: string) => t.replace(",", ".").split(":").reduce((n, p) => n * 60 + Number(p), 0);
  return text.replace(/\r/g, "").split(/\n\n+/).flatMap((block) => {
    const lines = block.split("\n");
    const at = lines.findIndex((l) => l.includes("-->"));
    if (at < 0) return [];
    const [start, end] = lines[at].split("-->").map((t) => seconds(t.trim().split(" ")[0]));
    const body = lines.slice(at + 1).join("\n").trim();
    return body && Number.isFinite(start) && Number.isFinite(end) ? [{ start, end, text: body }] : [];
  });
}
