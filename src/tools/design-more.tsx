"use client";

import { useState } from "react";
import { Controls, defaults, type Option } from "@/components/tool/Runner";
import { CopyButton, Field } from "@/components/tool/ui";
import { contrast, parseHex } from "@/lib/color";

type Rgb = [number, number, number];

function toHsl([r, g, b]: Rgb) {
  [r, g, b] = [r / 255, g / 255, b / 255];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  const s = d ? d / (1 - Math.abs(2 * l - 1)) : 0;
  const h = !d ? 0 : max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l] as const;
}
function toHex(h: number, s: number, l: number) {
  const f = (n: number) => {
    const k = (n + (((h % 360) + 360) % 360) / 30) % 12;
    const c = l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(c * 255).toString(16).padStart(2, "0");
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

function Swatches({ colors }: { colors: [string, string][] }) {
  return (
    <ul className="grid grid-cols-2 gap-2 sm:grid-cols-5">
      {colors.map(([name, hex]) => (
        <li key={name} className="card overflow-hidden">
          <div className="h-16" style={{ background: hex }} />
          <div className="p-2 text-xs"><p className="text-muted-foreground">{name}</p><p className="font-mono">{hex}</p></div>
        </li>
      ))}
    </ul>
  );
}

function Css({ code }: { code: string }) {
  return (
    <div className="space-y-2">
      <pre className="card overflow-auto p-4 text-sm"><code>{code}</code></pre>
      <CopyButton text={code} label="Copy CSS" />
    </div>
  );
}

function useControls(fields: Option[]) {
  const [values, setValues] = useState(() => defaults(fields));
  return { values, controls: <Controls fields={fields} values={values} onChange={setValues} />, n: (k: string) => Number(values[k]) || 0, s: (k: string) => String(values[k]) };
}

const paletteFields: Option[] = [{ key: "base", label: "Base colour", type: "color", value: "#e5533d" }];
function Palette() {
  const { controls, s } = useControls(paletteFields);
  const [h, sat, l] = toHsl(parseHex(s("base")) ?? [0, 0, 0]);
  const sets: [string, [string, string][]][] = [
    ["Shades", [50, 100, 200, 300, 400, 500, 600, 700, 800, 900].map((step, i) => [String(step), toHex(h, sat, [0.96, 0.91, 0.82, 0.72, 0.61, 0.5, 0.41, 0.32, 0.23, 0.15][i])])],
    ["Complementary", [["base", s("base")], ["opposite", toHex(h + 180, sat, l)]]],
    ["Analogous", [-30, -15, 0, 15, 30].map((d) => [`${d}°`, toHex(h + d, sat, l)])],
    ["Triadic", [0, 120, 240].map((d) => [`${d}°`, toHex(h + d, sat, l)])],
    ["Split complementary", [0, 150, 210].map((d) => [`${d}°`, toHex(h + d, sat, l)])],
  ];
  const css = `:root {\n${sets[0][1].map(([n, c]) => `  --brand-${n}: ${c};`).join("\n")}\n}`;
  return (
    <div className="space-y-5">
      {controls}
      <div data-result className="space-y-5">
        {sets.map(([name, colors]) => <section key={name}><h3 className="eyebrow mb-2">{name}</h3><Swatches colors={colors} /></section>)}
      </div>
      <Css code={css} />
    </div>
  );
}

const range = (key: string, label: string, value: number, min: number, max: number): Option => ({ key, label, type: "range", value, min, max });
const shadowFields: Option[] = [range("x", "Horizontal", 0, -50, 50), range("y", "Vertical", 12, -50, 50), range("blur", "Blur", 32, 0, 100), range("spread", "Spread", -4, -50, 50), range("alpha", "Opacity %", 25, 0, 100), { key: "color", label: "Colour", type: "color", value: "#000000" }, { key: "inset", label: "Inset", type: "checkbox", value: false }];
function Shadow() {
  const { controls, n, s, values } = useControls(shadowFields);
  const [r, g, b] = parseHex(s("color")) ?? [0, 0, 0];
  const value = `${values.inset ? "inset " : ""}${n("x")}px ${n("y")}px ${n("blur")}px ${n("spread")}px rgb(${r} ${g} ${b} / ${n("alpha")}%)`;
  return (
    <div className="space-y-5">
      {controls}
      <div data-result className="grid place-items-center rounded-xl border bg-white p-16"><div className="size-32 rounded-2xl bg-white" style={{ boxShadow: value }} /></div>
      <Css code={`box-shadow: ${value};`} />
    </div>
  );
}

const radiusFields: Option[] = [range("tl", "Top left", 24, 0, 160), range("tr", "Top right", 24, 0, 160), range("br", "Bottom right", 24, 0, 160), range("bl", "Bottom left", 24, 0, 160), { key: "unit", label: "Unit", type: "select", value: "px", options: [["px", "px"], ["%", "%"]] }];
function Radius() {
  const { controls, n, s } = useControls(radiusFields);
  const value = ["tl", "tr", "br", "bl"].map((k) => `${s("unit") === "%" ? Math.min(100, n(k)) : n(k)}${s("unit")}`).join(" ");
  return (
    <div className="space-y-5">
      {controls}
      <div data-result className="card grid place-items-center p-10"><div className="h-40 w-64 bg-brand" style={{ borderRadius: value }} /></div>
      <Css code={`border-radius: ${value};`} />
    </div>
  );
}

const scaleFields: Option[] = [{ key: "base", label: "Base size (px)", type: "number", value: 16, min: 8, max: 32 }, { key: "ratio", label: "Ratio", type: "select", value: "1.25", options: [["1.125", "1.125 major second"], ["1.2", "1.2 minor third"], ["1.25", "1.25 major third"], ["1.333", "1.333 perfect fourth"], ["1.5", "1.5 perfect fifth"], ["1.618", "1.618 golden"]] }];
function TypeScale() {
  const { controls, n } = useControls(scaleFields);
  const steps = [5, 4, 3, 2, 1, 0, -1, -2].map((p) => [p, (n("base") || 16) * n("ratio") ** p] as const);
  return (
    <div className="space-y-5">
      {controls}
      <ul data-result className="card divide-y overflow-hidden">
        {steps.map(([p, size]) => <li key={p} className="flex items-baseline gap-4 p-3"><span className="w-24 shrink-0 font-mono text-xs text-muted-foreground">{size.toFixed(1)}px</span><span className="truncate" style={{ fontSize: size }}>Everything in your pocket</span></li>)}
      </ul>
      <Css code={`:root {\n${steps.map(([p, size]) => `  --step-${p < 0 ? `n${-p}` : p}: ${(size / 16).toFixed(3)}rem;`).join("\n")}\n}`} />
    </div>
  );
}

const stacks: Record<string, string> = {
  system: "system-ui, sans-serif",
  geometric: "Avenir, Montserrat, 'Century Gothic', sans-serif",
  humanist: "Seravek, 'Gill Sans Nova', Ubuntu, Calibri, sans-serif",
  oldstyle: "'Iowan Old Style', 'Palatino Linotype', P052, serif",
  transitional: "Charter, 'Bitstream Charter', Cambria, serif",
  didone: "Didot, 'Bodoni MT', 'Noto Serif Display', serif",
  slab: "Rockwell, 'Rockwell Nova', 'Roboto Slab', serif",
  mono: "ui-monospace, 'Cascadia Code', Menlo, monospace",
};
const fontOptions = Object.keys(stacks).map((k): [string, string] => [k, k[0].toUpperCase() + k.slice(1)]);
const pairFields: Option[] = [
  { key: "head", label: "Headings", type: "select", value: "didone", options: fontOptions },
  { key: "body", label: "Body", type: "select", value: "humanist", options: fontOptions },
  { key: "title", label: "Sample heading", type: "text", value: "A quiet kind of confidence" },
];
function Pairing() {
  const { controls, s } = useControls(pairFields);
  return (
    <div className="space-y-5">
      {controls}
      <article data-result className="card p-6">
        <h3 className="text-3xl font-bold" style={{ fontFamily: stacks[s("head")] }}>{s("title")}</h3>
        <p className="mt-3 leading-relaxed" style={{ fontFamily: stacks[s("body")] }}>Good pairs contrast in shape but agree in mood. These stacks use fonts already on the device, so the preview depends on what is installed and nothing is downloaded.</p>
      </article>
      <Css code={`h1, h2, h3 { font-family: ${stacks[s("head")]}; }\nbody { font-family: ${stacks[s("body")]}; }`} />
    </div>
  );
}

function Contrast() {
  const [fg, setFg] = useState("#333333");
  const [bg, setBg] = useState("#ffffff");
  const a = parseHex(fg);
  const b = parseHex(bg);
  const ratio = a && b ? contrast(a, b) : 0;
  const pick = (label: string, value: string, set: (v: string) => void) => (
    <Field label={label}><div className="flex gap-2"><input type="color" aria-label={`${label} swatch`} className="input !h-11 !w-16" value={parseHex(value) ? value : "#000000"} onChange={(e) => set(e.target.value)} /><input name={label} className="input font-mono" value={value} onChange={(e) => set(e.target.value)} /></div></Field>
  );
  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">{pick("Text", fg, setFg)}{pick("Background", bg, setBg)}</div>
      <button type="button" className="btn" onClick={() => { setFg(bg); setBg(fg); }}>Swap</button>
      {ratio ? (
        <div data-result className="space-y-3">
          <div className="card p-6" style={{ color: fg, background: bg }}><p className="text-2xl font-semibold">Large text sample</p><p>Normal body text, as it would appear on this background.</p></div>
          <p className="text-4xl font-semibold tabular-nums">{ratio.toFixed(2)} : 1</p>
          <ul className="grid gap-2 sm:grid-cols-2">
            {([["Normal text AA", 4.5], ["Normal text AAA", 7], ["Large text AA", 3], ["Large text AAA", 4.5], ["Controls and graphics", 3]] as const).map(([name, need]) => <li key={name} className="card flex justify-between p-3"><span>{name}</span><span className={ratio >= need ? "text-ok" : "text-destructive"}>{ratio >= need ? "Pass" : "Fail"}</span></li>)}
          </ul>
        </div>
      ) : <p role="alert" className="text-destructive">Enter two hex colours.</p>}
    </div>
  );
}

export default {
  "palette-generator": Palette,
  "box-shadow-generator": Shadow,
  "border-radius-generator": Radius,
  "type-scale": TypeScale,
  "font-pairing": Pairing,
  "contrast-checker": Contrast,
};
