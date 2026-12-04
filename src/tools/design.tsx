"use client";

import { useState } from "react";
import { CopyButton, Field } from "@/components/tool/ui";
import { contrast, hsl, oklch, parseHex } from "@/lib/color";

function ColorPicker() {
  const [hex, setHex] = useState("#2f55d4");
  const rgb = parseHex(hex);
  const full = rgb ? `#${rgb.map((n) => n.toString(16).padStart(2, "0")).join("")}` : "#000000";
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Pick"><input type="color" className="input h-14" value={full} onChange={(e) => setHex(e.target.value)} /></Field>
        <Field label="Hex"><input className="input h-14 font-mono" value={hex} onChange={(e) => setHex(e.target.value)} /></Field>
      </div>
      {!rgb ? (
        <p role="alert" className="text-destructive">Enter a 3 or 6 digit hex colour.</p>
      ) : (
        <div data-result className="space-y-3">
          <div className="card h-24" style={{ background: full }} />
          {[full.toUpperCase(), `rgb(${rgb.join(" ")})`, hsl(rgb), oklch(rgb)].map((v) => (
            <div key={v} className="card flex items-center justify-between gap-3 p-3"><code>{v}</code><CopyButton text={v} /></div>
          ))}
          {([["white", [255, 255, 255]], ["black", [0, 0, 0]]] as const).map(([name, c]) => {
            const ratio = contrast(rgb, [...c]);
            return <p key={name} className="card p-3" style={{ background: full, color: name }}>Contrast with {name}: {ratio.toFixed(2)} : 1 · {ratio >= 7 ? "AAA" : ratio >= 4.5 ? "AA" : ratio >= 3 ? "AA large text only" : "fails"}</p>;
          })}
        </div>
      )}
    </div>
  );
}

function Gradient() {
  const [type, setType] = useState("linear");
  const [angle, setAngle] = useState(135);
  const [stops, setStops] = useState(["#2f55d4", "#d97fab"]);
  const list = stops.join(", ");
  const css = type === "linear" ? `linear-gradient(${angle}deg, ${list})` : type === "radial" ? `radial-gradient(circle, ${list})` : `conic-gradient(from ${angle}deg, ${list})`;
  return (
    <div className="space-y-4">
      <div data-result className="card h-56" style={{ background: css }} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Type"><select className="input" value={type} onChange={(e) => setType(e.target.value)}><option value="linear">Linear</option><option value="radial">Radial</option><option value="conic">Conic</option></select></Field>
        <Field label={`Angle: ${angle}°`}><input type="range" min={0} max={360} className="w-full" value={angle} disabled={type === "radial"} onChange={(e) => setAngle(Number(e.target.value))} /></Field>
      </div>
      <div className="flex flex-wrap gap-2">
        {stops.map((s, i) => <input key={i} type="color" aria-label={`Colour ${i + 1}`} className="input h-11 !w-20" value={s} onChange={(e) => setStops(stops.map((x, j) => (j === i ? e.target.value : x)))} />)}
        <button type="button" className="btn" disabled={stops.length >= 6} onClick={() => setStops([...stops, "#d8b640"])}>Add colour</button>
        <button type="button" className="btn" disabled={stops.length <= 2} onClick={() => setStops(stops.slice(0, -1))}>Remove</button>
      </div>
      <div className="card flex flex-wrap items-center justify-between gap-3 p-3"><code className="break-all">background: {css};</code><CopyButton text={`background: ${css};`} /></div>
    </div>
  );
}

export default { "color-picker": ColorPicker, "gradient-generator": Gradient };
