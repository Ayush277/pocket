"use client";

import { unzipSync } from "fflate";
import { bytesBlob, formatBytes, type Output } from "@/lib/files";
import { define } from "./define";

const types: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", pdf: "application/pdf", txt: "text/plain", json: "application/json" };
const limit = 500 * 1024 * 1024;

export default Object.fromEntries([
  define({
    slug: "zip-extractor",
    files: { kinds: ["any"], title: "Drop a ZIP file" },
    action: "Extract",
    note: "Password protected archives are not supported.",
    async run({ files: [file] }) {
      if (file.size > limit) throw new Error("Archives up to 500 MB can be opened.");
      let total = 0;
      let skipped = 0;
      let entries: Record<string, Uint8Array>;
      try {
        entries = unzipSync(new Uint8Array(await file.arrayBuffer()), {
          filter: (f) => {
            if (f.name.endsWith("/")) return false;
            // Refuse archives that expand far beyond a sensible size.
            if (total + f.originalSize > limit) return skipped++, false;
            total += f.originalSize;
            return true;
          },
        });
      } catch {
        throw new Error("This ZIP could not be read. It may be damaged or password protected.");
      }
      const files: Output[] = Object.entries(entries).map(([path, bytes]) => ({ name: path.split("/").filter((p) => p && p !== "." && p !== "..").join("_"), blob: bytesBlob(bytes, types[path.split(".").pop()!.toLowerCase()] ?? "application/octet-stream") }));
      if (!files.length) throw new Error("Nothing could be extracted.");
      return { files, note: `${files.length} files, ${formatBytes(total)}${skipped ? ` · ${skipped} skipped because the total passed 500 MB` : ""}` };
    },
  }),
]);
