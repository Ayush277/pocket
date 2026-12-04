"use client";

import { FileIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Empty, ToolGrid } from "@/components/ui";
import { hold } from "@/lib/bus";
import { formatBytes } from "@/lib/files";
import { listRecent, openCopy, recentEvent, type Recent } from "@/lib/recent";
import { useStore } from "@/lib/store";
import { getTool, type Tool } from "@/registry/tools";

export function Favorites() {
  const list = useStore().favorites.map(getTool).filter((t): t is Tool => Boolean(t));
  return list.length ? <ToolGrid tools={list} /> : <Empty title="No favorites yet">Tap the star on a tool to pin it here.</Empty>;
}

export function RecentFiles({ limit = 100 }: { limit?: number }) {
  const [items, setItems] = useState<Recent[]>();
  const router = useRouter();
  useEffect(() => {
    const load = () => listRecent().then(setItems);
    load();
    addEventListener(recentEvent, load);
    return () => removeEventListener(recentEvent, load);
  }, []);
  if (!items) return <p className="text-muted-foreground">Loading…</p>;
  if (!items.length) return <Empty title="Nothing here yet">Files you open show up here. Only this browser keeps them.</Empty>;
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {items.slice(0, limit).map((r) => (
        <li key={r.id}>
          <button
            type="button"
            className="card flex w-full items-center gap-3 p-3 text-left"
            onClick={async () => {
              const file = r.hasCopy ? await openCopy(r) : undefined;
              if (file) hold([file]);
              router.push(`/tools/${r.tool}/`);
            }}
          >
            {r.thumb ? <img src={r.thumb} alt="" className="size-12 rounded object-cover" /> : <FileIcon className="size-8" aria-hidden />}
            <span className="min-w-0">
              <span className="block truncate font-semibold">{r.name}</span>
              <span className="block text-sm text-muted-foreground">
                {formatBytes(r.size)} · {getTool(r.tool)?.name} · {r.hasCopy ? "reopens in one click" : "choose the file again"}
              </span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
