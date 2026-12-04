"use client";

import { Download, FileUp, MousePointerClick } from "lucide-react";
import { useT, type Key } from "@/lib/i18n";

/** Three steps, each acting itself out on a loop. */
export function HowItWorks() {
  const t = useT();
  const steps: [Key, Key, React.ReactNode][] = [
    ["how1", "how1Text", <><span className="demo-button" /><span className="demo-ripple" /><MousePointerClick className="demo-finger size-6 fill-background" /></>],
    ["how2", "how2Text", <><FileUp className="demo-drop size-6" /><span className="demo-tray" /></>],
    ["how3", "how3Text", <><Download className="demo-save size-6" /><span className="demo-tray" /></>],
  ];
  return (
    <ol className="grid gap-3 sm:grid-cols-3">
      {steps.map(([title, text, art], i) => (
        <li key={title} className="card spot pop flex items-center gap-4 p-4 sm:flex-col sm:text-center" style={{ "--i": i } as React.CSSProperties}>
          <span aria-hidden className="demo">{art}</span>
          <span>
            <span className="block font-medium">{i + 1}. {t(title)}</span>
            <span className="text-sm text-muted-foreground">{t(text)}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}
