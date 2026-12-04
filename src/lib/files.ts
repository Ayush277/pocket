export type Kind = "pdf" | "image" | "csv" | "json" | "text" | "audio" | "video" | "any";

export function kindOf(file: File): Kind {
  const name = file.name.toLowerCase();
  const type = file.type;
  if (type === "application/pdf" || name.endsWith(".pdf")) return "pdf";
  if (type.startsWith("image/")) return "image";
  if (name.endsWith(".csv") || name.endsWith(".tsv")) return "csv";
  if (name.endsWith(".json")) return "json";
  if (type.startsWith("audio/")) return "audio";
  if (type.startsWith("video/")) return "video";
  if (type.startsWith("text/") || /\.(txt|md|log|ya?ml|xml|html|css|js|ts)$/.test(name)) return "text";
  return "any";
}

export const accepts = (list: readonly string[], file: File) => list.includes("any") || list.includes(kindOf(file));

export const acceptAttr = (list: readonly string[]) =>
  list.includes("any")
    ? undefined
    : list
        .map(
          (k) =>
            ({ pdf: ".pdf,application/pdf", image: "image/*", csv: ".csv,.tsv", json: ".json", text: "text/*,.md,.txt,.log,.json,.csv", audio: "audio/*", video: "video/*" })[k],
        )
        .join(",");

export function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  const units = ["KB", "MB", "GB"];
  let i = 0;
  for (n /= 1024; n >= 1024 && i < units.length - 1; i++) n /= 1024;
  return `${n.toFixed(1)} ${units[i]}`;
}

export const baseName = (name: string) => name.replace(/\.[^.]+$/, "") || "file";

export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export const textBlob = (text: string, type = "text/plain") => new Blob([text], { type: `${type};charset=utf-8` });

export const bytesBlob = (bytes: Uint8Array, type: string) => new Blob([bytes as Uint8Array<ArrayBuffer>], { type });

export type Output = { name: string; blob: Blob };

/** Keeps names unique so nothing is overwritten inside a ZIP. */
export function uniqueNames(files: Output[]) {
  const seen = new Set<string>();
  return files.map((f) => {
    let name = f.name;
    for (let i = 2; seen.has(name); i++) name = f.name.replace(/(\.[^.]+)?$/, `-${i}$1`);
    seen.add(name);
    return { ...f, name };
  });
}

export async function zip(files: Output[]) {
  const { zipSync } = await import("fflate");
  const entries: Record<string, Uint8Array> = {};
  for (const f of uniqueNames(files)) entries[f.name] = new Uint8Array(await f.blob.arrayBuffer());
  return bytesBlob(zipSync(entries), "application/zip");
}

/** "1 page", "3 pages". */
export const plural = (n: number, word: string, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;
