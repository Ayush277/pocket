"use client";

import { Stats } from "@/components/tool/Stats";
import { formatBytes, zip } from "@/lib/files";
import { define } from "./define";

const signatures: [string, number, string][] = [
  ["PDF document", 0, "25504446"], ["PNG image", 0, "89504e47"], ["JPEG image", 0, "ffd8ff"], ["GIF image", 0, "47494638"],
  ["ZIP archive (or Office file)", 0, "504b0304"], ["GZIP archive", 0, "1f8b"], ["MP3 audio", 0, "494433"], ["MP4 or MOV video", 4, "66747970"],
  ["WebP image", 8, "57454250"], ["WAV audio", 8, "57415645"], ["Ogg media", 0, "4f676753"], ["WebM or MKV video", 0, "1a45dfa3"], ["7-Zip archive", 0, "377abcaf"],
];

/** Text has no signature of its own, so it is recognised by decoding cleanly and holding no control bytes. */
function looksLikeText(bytes: Uint8Array) {
  if (!bytes.length || bytes.some((c) => c < 32 && c !== 9 && c !== 10 && c !== 12 && c !== 13)) return false;
  try {
    new TextDecoder("utf-8", { fatal: true }).decode(bytes, { stream: true });
    return true;
  } catch {
    return false;
  }
}

const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");

export default Object.fromEntries([
  define({
    slug: "zip-creator",
    files: { kinds: ["any"], multiple: true, title: "Drop files to bundle" },
    action: "Create ZIP",
    fields: [{ key: "name", label: "Archive name", type: "text", value: "archive" }],
    async run({ files, values }) {
      if (files.reduce((n, f) => n + f.size, 0) > 500 * 1024 * 1024) throw new Error("Keep the total under 500 MB.");
      const name = String(values.name).replace(/[\\/]/g, "-").trim() || "archive";
      return { files: [{ name: `${name}.zip`, blob: await zip(files.map((f) => ({ name: f.name, blob: f }))) }] };
    },
  }),
  define({
    slug: "file-inspector",
    files: { kinds: ["any"], title: "Drop any file" },
    action: "Inspect",
    async run({ files: [file] }) {
      if (file.size > 500 * 1024 * 1024) throw new Error("Files up to 500 MB can be inspected.");
      const buffer = await file.arrayBuffer();
      const head = new Uint8Array(buffer.slice(0, 256));
      const found = signatures.find(([, at, sig]) => hex(head.subarray(at, at + sig.length / 2)) === sig)?.[0] ?? (looksLikeText(new Uint8Array(buffer.slice(0, 4096))) ? "Plain text (UTF-8)" : undefined);
      const digest = hex(new Uint8Array(await crypto.subtle.digest("SHA-256", buffer)));
      const dump = Array.from({ length: Math.ceil(head.length / 16) }, (_, i) => {
        const row = head.subarray(i * 16, i * 16 + 16);
        return `${(i * 16).toString(16).padStart(4, "0")}  ${hex(row).replace(/../g, "$& ").padEnd(48)} ${Array.from(row, (c) => (c > 31 && c < 127 ? String.fromCharCode(c) : ".")).join("")}`;
      }).join("\n");
      return {
        node: (
          <div className="space-y-3">
            <Stats data={{ "Detected type": found ?? "Unknown signature", "Reported type": file.type || "none", Size: formatBytes(file.size), Modified: new Date(file.lastModified).toLocaleString() }} />
            <p className="card break-all p-3 font-mono text-sm">SHA-256: {digest}</p>
            <pre className="card overflow-auto p-3 text-xs">{dump}</pre>
          </div>
        ),
      };
    },
  }),
]);
