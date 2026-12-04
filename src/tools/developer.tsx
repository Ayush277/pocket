"use client";

import { define } from "./define";
import { Diff } from "./diff";
import { Regex } from "./regex";

const toB64 = (bytes: Uint8Array) => {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};
const fromB64 = (input: string) => {
  const clean = input.replace(/^data:[^,]*,/, "").replace(/\s/g, "").replace(/-/g, "+").replace(/_/g, "/");
  try {
    return Uint8Array.from(atob(clean), (c) => c.charCodeAt(0));
  } catch {
    throw new Error("This is not valid Base64.");
  }
};

function uuid7() {
  const b = crypto.getRandomValues(new Uint8Array(16));
  let t = Date.now();
  for (let i = 5; i >= 0; i--) { b[i] = t % 256; t = Math.floor(t / 256); }
  b[6] = (b[6] & 0x0f) | 0x70;
  b[8] = (b[8] & 0x3f) | 0x80;
  return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("").replace(/^(.{8})(.{4})(.{4})(.{4})/, "$1-$2-$3-$4-");
}

export default Object.fromEntries([
  define({
    slug: "base64-encoder",
    files: { kinds: ["any"], min: 0, title: "Optional: choose a file to encode" },
    fields: [
      { key: "mode", label: "Direction", type: "select", value: "encode", options: [["encode", "Encode"], ["decode", "Decode to text"], ["file", "Decode to file"]] },
      { key: "text", label: "Text (ignored when a file is chosen)", type: "text", value: "" },
      { key: "url", label: "URL-safe output", type: "checkbox", value: false },
    ],
    action: "Convert",
    async run({ files, values }) {
      const text = String(values.text);
      if (values.mode === "encode") {
        if (!files.length && !text) throw new Error("Enter text or choose a file.");
        if (files[0]?.size > 10 * 1024 * 1024) throw new Error("Files up to 10 MB can be encoded.");
        let out = toB64(files[0] ? new Uint8Array(await files[0].arrayBuffer()) : new TextEncoder().encode(text));
        if (values.url) out = out.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
        return { text: out, textName: "encoded.txt" };
      }
      const source = files[0] ? await files[0].text() : text;
      if (!source) throw new Error("Enter Base64 or choose a file containing it.");
      const bytes = fromB64(source);
      if (values.mode === "file") return { files: [{ name: "decoded.bin", blob: new Blob([bytes]) }] };
      try {
        return { text: new TextDecoder("utf-8", { fatal: true }).decode(bytes) };
      } catch {
        throw new Error("The result is not text. Use Decode to file.");
      }
    },
  }),
  define({
    slug: "uuid-generator",
    action: "Generate",
    fields: [
      { key: "version", label: "Version", type: "select", value: "4", options: [["4", "v4 (random)"], ["7", "v7 (time ordered)"]] },
      { key: "count", label: "How many", type: "number", value: 5, min: 1, max: 1000 },
      { key: "upper", label: "Uppercase", type: "checkbox", value: false },
    ],
    run({ values }) {
      const count = Math.min(1000, Math.max(1, Math.floor(Number(values.count) || 1)));
      const list = Array.from({ length: count }, () => (values.version === "7" ? uuid7() : crypto.randomUUID())).join("\n");
      return { text: values.upper ? list.toUpperCase() : list, textName: "uuids.txt" };
    },
  }),
  define({
    slug: "jwt-decoder",
    input: { label: "Token", sample: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjMiLCJuYW1lIjoiQWRhIiwiZXhwIjo0MTAyNDQ0ODAwfQ.c2lnbmF0dXJl" },
    live: true,
    note: "The signature is not verified. Do not trust a token just because it decodes.",
    run({ text }) {
      const parts = text.trim().split(".");
      if (parts.length !== 3) throw new Error("A JWT has three parts separated by dots.");
      const read = (p: string) => {
        try {
          return JSON.parse(new TextDecoder().decode(fromB64(p)));
        } catch {
          throw new Error("A part of this token is not valid JSON.");
        }
      };
      const header = read(parts[0]);
      const payload = read(parts[1]);
      const when = typeof payload?.exp === "number" ? new Date(payload.exp * 1000) : undefined;
      const note = when && !Number.isNaN(when.getTime()) ? `${when.getTime() < Date.now() ? "Expired" : "Expires"} ${when.toISOString()}` : "No expiry claim.";
      return { text: JSON.stringify({ header, payload }, null, 2), textName: "token.json", note };
    },
  }),
  ["diff-checker", Diff],
  ["regex-tester", Regex],
]);
