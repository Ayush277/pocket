"use client";

import QRCode from "qrcode";
import { useState } from "react";
import { Field } from "@/components/tool/ui";
import { textBlob } from "@/lib/files";
import { define } from "./define";

/** Each unit is its size in the group's base unit. */
const units: Record<string, Record<string, number>> = {
  Length: { metre: 1, kilometre: 1000, centimetre: 0.01, millimetre: 0.001, mile: 1609.344, yard: 0.9144, foot: 0.3048, inch: 0.0254 },
  Weight: { kilogram: 1, gram: 0.001, tonne: 1000, pound: 0.45359237, ounce: 0.028349523125 },
  Area: { "square metre": 1, "square kilometre": 1e6, hectare: 10000, acre: 4046.8564224, "square foot": 0.09290304 },
  Volume: { litre: 1, millilitre: 0.001, "cubic metre": 1000, "US gallon": 3.785411784, "US cup": 0.2365882365 },
  Speed: { "metre/second": 1, "km/hour": 1 / 3.6, "mile/hour": 0.44704, knot: 0.514444444 },
  Data: { byte: 1, kilobyte: 1e3, megabyte: 1e6, gigabyte: 1e9, kibibyte: 1024, mebibyte: 1048576, gibibyte: 1073741824, bit: 0.125 },
  Time: { second: 1, minute: 60, hour: 3600, day: 86400, week: 604800 },
  Temperature: { celsius: 0, fahrenheit: 0, kelvin: 0 },
};

function convert(group: string, v: number, from: string, to: string) {
  if (group !== "Temperature") return (v * units[group][from]) / units[group][to];
  const c = from === "celsius" ? v : from === "kelvin" ? v - 273.15 : ((v - 32) * 5) / 9;
  return to === "celsius" ? c : to === "kelvin" ? c + 273.15 : (c * 9) / 5 + 32;
}

function Units() {
  const [group, setGroup] = useState("Length");
  const [value, setValue] = useState("1");
  const [from, setFrom] = useState("kilometre");
  const [to, setTo] = useState("mile");
  const names = Object.keys(units[group]);
  const result = value.trim() === "" ? NaN : convert(group, Number(value), from, to);
  const select = (label: string, v: string, set: (s: string) => void) => (
    <Field label={label}><select className="input" value={v} onChange={(e) => set(e.target.value)}>{names.map((n) => <option key={n}>{n}</option>)}</select></Field>
  );
  return (
    <div className="space-y-4">
      <Field label="Measure"><select className="input" value={group} onChange={(e) => { const g = e.target.value; const n = Object.keys(units[g]); setGroup(g); setFrom(n[0]); setTo(n[1]); }}>{Object.keys(units).map((g) => <option key={g}>{g}</option>)}</select></Field>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Value"><input type="number" className="input" value={value} onChange={(e) => setValue(e.target.value)} /></Field>
        {select("From", from, setFrom)}
        {select("To", to, setTo)}
      </div>
      <button type="button" className="btn" onClick={() => { setFrom(to); setTo(from); }}>Swap</button>
      <p data-result className="card p-5 text-2xl font-semibold">{Number.isFinite(result) ? `${Number(result.toPrecision(10))} ${to}` : "Enter a number"}</p>
    </div>
  );
}

export default Object.fromEntries([
  define({
    slug: "qr-code-generator",
    input: { label: "Link or text", sample: "https://example.com" },
    live: true,
    fields: [
      { key: "size", label: "Size (px)", type: "number", value: 512, min: 128, max: 2048 },
      { key: "level", label: "Error correction", type: "select", value: "M", options: [["L", "Low"], ["M", "Medium"], ["Q", "High"], ["H", "Highest"]] },
      { key: "dark", label: "Colour", type: "color", value: "#000000" },
      { key: "light", label: "Background", type: "color", value: "#ffffff" },
    ],
    note: "Test the code with a phone before printing. Low contrast colours may not scan.",
    async run({ text, values }) {
      const options = { width: Math.min(2048, Math.max(128, Number(values.size) || 512)), errorCorrectionLevel: values.level as "M", color: { dark: String(values.dark), light: String(values.light) }, margin: 4 };
      try {
        const png = await (await fetch(await QRCode.toDataURL(text, options))).blob();
        const svg = textBlob(await QRCode.toString(text, { ...options, type: "svg" }), "image/svg+xml");
        return { files: [{ name: "qr.png", blob: png }, { name: "qr.svg", blob: svg }] };
      } catch {
        throw new Error("That is too much text for a QR code. Shorten it or lower error correction.");
      }
    },
  }),
  ["unit-converter", Units],
]);
