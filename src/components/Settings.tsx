"use client";

import { useEffect, useState } from "react";
import { formatBytes } from "@/lib/files";
import { clearRecent, copyLimit, dropCopies, recentEvent } from "@/lib/recent";
import { update, useStore } from "@/lib/store";
import { HoldToConfirmButton } from "./relic/hold-to-confirm-button";
import { StretchSwitch } from "./relic/stretch-switch";
import { languages } from "@/lib/i18n";
import { ThemePicker } from "./shell/ThemeControls";
import { eraseVault } from "@/lib/vault";
import { Section } from "./ui";

function Toggle({ label, help, on, set }: { label: string; help: string; on: boolean; set: (v: boolean) => void }) {
  return (
    <div className="card flex items-center justify-between gap-4 p-4">
      <span><span className="block font-medium">{label}</span><span className="text-sm text-muted-foreground">{help}</span></span>
      <StretchSwitch aria-label={label} checked={on} onCheckedChange={set} />
    </div>
  );
}

export function LocalData() {
  const [used, setUsed] = useState("");
  useEffect(() => {
    const read = () =>
      navigator.storage?.estimate().then((e) => setUsed(`${formatBytes(e.usage ?? 0)} used of about ${formatBytes(e.quota ?? 0)}, including the offline copy of the app.`));
    read();
    addEventListener(recentEvent, read);
    return () => removeEventListener(recentEvent, read);
  }, []);
  async function erase() {
    await clearRecent().catch(() => {});
    await eraseVault().catch(() => {});
    localStorage.clear();
    location.reload();
  }
  return (
    <div>
      <p className="mb-3 text-muted-foreground">{used || "Storage estimate unavailable."}</p>
      <HoldToConfirmButton variant="destructive" onConfirm={erase} confirmedChildren="Erased">Hold to erase all local data</HoldToConfirmButton>
    </div>
  );
}

export function SettingsPanel() {
  const s = useStore();
  return (
    <>
      <Section title="Theme"><ThemePicker /></Section>
      <Section title="Language">
        <select aria-label="Language" className="input max-w-xs" value={s.language} onChange={(e) => update(() => ({ language: e.target.value }))}>
          {languages.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
        </select>
        <p className="mt-2 text-sm text-muted-foreground">Menus and the home page are translated. Tool screens are in English for now.</p>
      </Section>
      <Section title="Files">
        <div className="space-y-3">
          <Toggle label="Remember recent files" help="Names, sizes and small thumbnails, encrypted on this device." on={s.rememberFiles} set={(v) => update(() => ({ rememberFiles: v }))} />
          <Toggle label="Keep copies of recent files" help={`Files up to ${formatBytes(copyLimit)} are stored encrypted in this browser so they reopen in one click.`} on={s.keepCopies} set={(v) => { update(() => ({ keepCopies: v })); if (!v) dropCopies(); }} />
          <button type="button" className="btn" onClick={() => clearRecent()}>Clear recent files</button>
        </div>
      </Section>
      <Section title="Interface">
        <div className="space-y-3">
          <Toggle label="Animations and smooth scrolling" help="Turn off for a calmer, simpler screen." on={s.motion} set={(v) => update(() => ({ motion: v }))} />
          <Toggle label="Step-by-step guide" help="Shows what to do next on every tool, with animation." on={s.guide} set={(v) => update(() => ({ guide: v }))} />
          <Toggle label="Collapse sidebar" help="Show icons only on wide screens." on={s.collapsed} set={(v) => update(() => ({ collapsed: v }))} />
          <button type="button" className="btn" onClick={() => update(() => ({ history: [] }))}>Clear tool history</button>
        </div>
      </Section>
      <Section title="Local data"><LocalData /></Section>
    </>
  );
}

export function Capabilities() {
  const [list, setList] = useState<[string, boolean][]>([]);
  useEffect(() => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1;
    const encodes = (t: string) => canvas.toDataURL(t).startsWith(`data:${t}`);
    setList([
      ["Web Workers", "Worker" in window],
      ["Offline cache (service worker)", "serviceWorker" in navigator],
      ["Secure random and hashing", Boolean(crypto.subtle)],
      ["WebP export", encodes("image/webp")],
      ["AVIF export", encodes("image/avif")],
      ["Audio decoding", "AudioContext" in window],
    ]);
  }, []);
  return (
    <ul className="space-y-1">
      {list.map(([n, ok]) => <li key={n}>{ok ? "✓" : "✕"} {n} <span className="text-muted-foreground">{ok ? "supported" : "not available"}</span></li>)}
    </ul>
  );
}
