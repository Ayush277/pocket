"use client";

import { Moon, Sun } from "lucide-react";
import { useEffect, useSyncExternalStore } from "react";
import { StretchTabs } from "@/components/relic/stretch-tabs";
import { applyTheme, readTheme, setTheme, themeEvent, type Theme } from "@/lib/theme";

function subscribe(notify: () => void) {
  const media = matchMedia("(prefers-color-scheme: dark)");
  const sync = () => {
    applyTheme(readTheme());
    notify();
  };
  media.addEventListener("change", sync);
  addEventListener("storage", sync);
  addEventListener(themeEvent, notify);
  return () => {
    media.removeEventListener("change", sync);
    removeEventListener("storage", sync);
    removeEventListener(themeEvent, notify);
  };
}

const useTheme = () => useSyncExternalStore(subscribe, readTheme, () => "system" as Theme);

export function ThemeToggle() {
  const theme = useTheme();
  useEffect(() => applyTheme(theme), [theme]);
  const flip = () => setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
  return (
    <button type="button" onClick={flip} aria-label="Switch theme" className="btn !rounded-full !px-2.5">
      <Sun className="hidden size-4 dark:block" />
      <Moon className="size-4 dark:hidden" />
    </button>
  );
}

export function ThemePicker() {
  const theme = useTheme();
  return (
    <StretchTabs
      aria-label="Theme"
      value={theme}
      onValueChange={(v) => setTheme(v as Theme)}
      items={[{ value: "light", label: "Light" }, { value: "dark", label: "Dark" }, { value: "system", label: "System" }]}
    />
  );
}
