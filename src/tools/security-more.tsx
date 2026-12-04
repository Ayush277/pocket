"use client";

import { wordlist } from "@scure/bip39/wordlists/english.js";
import { Stats } from "@/components/tool/Stats";
import { randomIndex } from "@/lib/random";
import { define } from "./define";

const count = (v: unknown, max = 100) => Math.min(max, Math.max(1, Math.floor(Number(v) || 1)));
const alphabets: Record<string, string> = {
  alnum: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789",
  hex: "0123456789abcdef",
  readable: "ABCDEFGHJKMNPQRSTVWXYZ23456789",
  digits: "0123456789",
  url: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_",
};

const decode = (part: string) => {
  try {
    return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(part.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0))));
  } catch {
    throw new Error("This is not a readable JWT.");
  }
};
const span = (seconds: number) => {
  const s = Math.abs(Math.round(seconds));
  return s >= 86400 ? `${(s / 86400).toFixed(1)} days` : s >= 3600 ? `${(s / 3600).toFixed(1)} hours` : s >= 60 ? `${Math.round(s / 60)} minutes` : `${s} seconds`;
};

export default Object.fromEntries([
  define({
    slug: "passphrase-generator",
    fields: [
      { key: "words", label: "Words", type: "range", value: 6, min: 4, max: 12 },
      { key: "count", label: "How many", type: "number", value: 3, min: 1, max: 50 },
      { key: "sep", label: "Separator", type: "text", value: "-" },
      { key: "capital", label: "Capitalise words", type: "checkbox", value: false },
      { key: "digit", label: "Add a number", type: "checkbox", value: false },
    ],
    action: "Generate",
    note: "Words come from the 2048 word BIP-39 English list. These are passphrases, not wallet recovery phrases.",
    run({ values }) {
      const n = Number(values.words);
      const make = () => {
        const words = Array.from({ length: n }, () => wordlist[randomIndex(wordlist.length)]).map((w) => (values.capital ? w[0].toUpperCase() + w.slice(1) : w));
        if (values.digit) words[randomIndex(n)] += randomIndex(100);
        return words.join(String(values.sep));
      };
      return { text: Array.from({ length: count(values.count, 50) }, make).join("\n"), textName: "passphrases.txt", note: `About ${Math.round(n * 11)} bits of entropy each` };
    },
  }),
  define({
    slug: "random-string-generator",
    fields: [
      { key: "length", label: "Length", type: "number", value: 32, min: 1, max: 4096 },
      { key: "count", label: "How many", type: "number", value: 5, min: 1, max: 100 },
      { key: "set", label: "Characters", type: "select", value: "alnum", options: [["alnum", "Letters and numbers"], ["hex", "Hex"], ["readable", "Easy to read"], ["digits", "Digits"], ["url", "URL safe"]] },
    ],
    action: "Generate",
    run({ values }) {
      const pool = alphabets[String(values.set)];
      const length = count(values.length, 4096);
      return { text: Array.from({ length: count(values.count) }, () => Array.from({ length }, () => pool[randomIndex(pool.length)]).join("")).join("\n"), textName: "strings.txt" };
    },
  }),
  define({
    slug: "secret-key-generator",
    fields: [
      { key: "bytes", label: "Strength", type: "select", value: "32", options: [["16", "128 bit"], ["24", "192 bit"], ["32", "256 bit"], ["64", "512 bit"]] },
      { key: "format", label: "Format", type: "select", value: "hex", options: [["hex", "Hex"], ["b64", "Base64"], ["url", "Base64 URL"], ["env", "Environment line"]] },
      { key: "count", label: "How many", type: "number", value: 3, min: 1, max: 50 },
    ],
    action: "Generate",
    run({ values }) {
      const make = (_: unknown, i: number) => {
        const bytes = crypto.getRandomValues(new Uint8Array(Number(values.bytes)));
        const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
        const b64 = btoa(String.fromCharCode(...bytes));
        return values.format === "hex" ? hex : values.format === "b64" ? b64 : values.format === "url" ? b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "") : `SECRET_KEY_${i + 1}=${hex}`;
      };
      return { text: Array.from({ length: count(values.count, 50) }, make).join("\n"), textName: "keys.txt" };
    },
  }),
  define({
    slug: "token-expiry-inspector",
    input: { label: "JWT", sample: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjMiLCJpYXQiOjE3NjAwMDAwMDAsImV4cCI6NDEwMjQ0NDgwMH0.c2lnbmF0dXJl" },
    live: true,
    note: "Reads the claims only. The signature is not verified.",
    run({ text }) {
      const parts = text.trim().replace(/^Bearer\s+/i, "").split(".");
      if (parts.length !== 3) throw new Error("A JWT has three parts separated by dots.");
      const header = decode(parts[0]);
      const claims = decode(parts[1]);
      const now = Date.now() / 1000;
      const when = (t: unknown) => (typeof t === "number" ? new Date(t * 1000).toLocaleString() : "Not set");
      const status = typeof claims.exp !== "number" ? "Never expires" : claims.exp <= now ? `Expired ${span(now - claims.exp)} ago` : typeof claims.nbf === "number" && claims.nbf > now ? `Not valid for ${span(claims.nbf - now)}` : `Valid for ${span(claims.exp - now)}`;
      return { node: <Stats data={{ Status: status, "Expires": when(claims.exp), "Issued": when(claims.iat), "Not before": when(claims.nbf), Lifetime: typeof claims.exp === "number" && typeof claims.iat === "number" ? span(claims.exp - claims.iat) : "Unknown", Algorithm: String(header.alg ?? "Unknown") }} /> };
    },
  }),
]);
