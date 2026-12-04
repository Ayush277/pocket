"use client";

import { Search, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { deliver } from "@/lib/bus";
import { useStore } from "@/lib/store";
import { getTool, search, tools, type Tool } from "@/registry/tools";

/** Command palette plus the global open-file and paste shortcuts. */
export function Commands() {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const router = useRouter();
  const { history } = useStore();

  const recent = history.map(getTool).filter((t): t is Tool => Boolean(t));
  const results = query ? search(query) : [...recent, ...tools.filter((t) => !history.includes(t.slug))];
  const shown = results.slice(0, 12);

  const open = () => {
    setQuery("");
    setActive(0);
    dialog.current?.showModal();
  };
  const go = (t: Tool) => {
    dialog.current?.close();
    router.push(`/tools/${t.slug}/`);
  };

  useEffect(() => {
    const send = (files: File[]) => {
      if (files.length && !deliver(files)) router.push("/");
    };
    const key = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey)) return;
      const k = e.key.toLowerCase();
      if (k === "k") {
        e.preventDefault();
        if (dialog.current?.open) dialog.current.close();
        else open();
      }
      if (k === "o") {
        e.preventDefault();
        const picker = document.createElement("input");
        picker.type = "file";
        picker.multiple = true;
        picker.onchange = () => send([...(picker.files ?? [])]);
        picker.click();
      }
    };
    const paste = (e: ClipboardEvent) => {
      const files = [...(e.clipboardData?.files ?? [])];
      if (!files.length) return;
      e.preventDefault();
      send(files);
    };
    addEventListener("keydown", key);
    addEventListener("paste", paste);
    addEventListener("pocket:search", open);
    return () => {
      removeEventListener("keydown", key);
      removeEventListener("paste", paste);
      removeEventListener("pocket:search", open);
    };
  }, [router]);

  return (
    <dialog
      ref={dialog}
      aria-label="Search tools"
      onClick={(e) => e.target === dialog.current && dialog.current?.close()}
      className="card page-enter mx-auto mt-3 w-[min(36rem,calc(100%-1.5rem))] bg-card p-0 text-foreground shadow-2xl backdrop:bg-black/60 backdrop:backdrop-blur-sm sm:mt-[10vh]"
    >
      <div className="flex items-center gap-2 border-b border-border px-4">
        <Search className="size-4" aria-hidden />
        <input
          ref={input}
          autoFocus
          aria-label="Search tools"
          placeholder="Search tools…"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              setActive((a) => (a + (e.key === "ArrowDown" ? 1 : -1) + shown.length) % (shown.length || 1));
            }
            if (e.key === "Enter" && shown[active]) go(shown[active]);
          }}
          className="w-full bg-transparent py-4 outline-none"
        />
        <button type="button" onClick={() => dialog.current?.close()} aria-label="Close search" className="grid size-11 shrink-0 place-items-center rounded-md text-muted-foreground"><X className="size-5" /></button>
      </div>
      <ul data-lenis-prevent className="max-h-[55dvh] overflow-y-auto overscroll-contain p-2">
        {shown.map((t, i) => (
          <li key={t.slug}>
            <button
              type="button"
              onMouseEnter={() => setActive(i)}
              onClick={() => go(t)}
              aria-current={i === active}
              className={`flex min-h-12 w-full items-center justify-between gap-3 rounded-md px-3 py-2 text-left ${i === active ? "bg-foreground text-background" : ""}`}
            >
              <span className="font-semibold">{t.name}</span>
              <span className="text-xs uppercase opacity-70">{t.category}</span>
            </button>
          </li>
        ))}
        {!shown.length && <li className="p-4 text-center text-muted-foreground">No tool matches “{query}”.</li>}
      </ul>
    </dialog>
  );
}

export const openSearch = () => dispatchEvent(new Event("pocket:search"));
