"use client";

import { T, useT } from "@/lib/i18n";

export function Support() {
  const t = useT();
  return (
    <div className="inline-flex flex-col items-center gap-1.5">
      <button type="button" className="uv-support" aria-disabled="true" title={t("upcoming")}>
        <T k="support" />
        <svg viewBox="0 0 24 24" aria-hidden><path d="M16.5 3C19.54 3 22 5.5 22 9c0 7-7.5 11-10 12.5C9.5 20 2 16 2 9c0-3.5 2.5-6 5.5-6C9.36 3 11 4 12 5c1-1 2.64-2 4.5-2z" /></svg>
      </button>
      <span className="eyebrow">Donations · <T k="upcoming" /></span>
    </div>
  );
}
