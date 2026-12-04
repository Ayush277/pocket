"use client";

/* Highlight that glides between cells, adapted from Vengeance UI "highlight-grid", MIT © 2025-2026 Ashutoshx7. */
import Link from "next/link";
import { useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { categories } from "@/registry/categories";
import { toolsIn } from "@/registry/tools";
import { categoryIcons } from "../icons";

export function CategoryGrid({ compact = false, onPick }: { compact?: boolean; onPick?: () => void }) {
  const [box, setBox] = useState<{ x: number; y: number; w: number; h: number; color: string }>();
  const list = useRef<HTMLUListElement>(null);
  const move = (el: HTMLElement, color: string) => setBox({ x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight, color });

  return (
    <ul ref={list} onPointerLeave={() => setBox(undefined)} className={cn("relative isolate grid grid-cols-4 gap-2 sm:gap-2.5", !compact && "md:grid-cols-5 xl:grid-cols-7")}>
      <li
        aria-hidden
        className="pointer-events-none absolute left-0 top-0 z-0 rounded-2xl transition-[transform,width,height,opacity,background-color] duration-300 ease-out"
        style={box ? { transform: `translate(${box.x}px, ${box.y}px)`, width: box.w, height: box.h, opacity: 0.18, backgroundColor: box.color } : { opacity: 0 }}
      />
      {categories.map((c, i) => {
        const Icon = categoryIcons[c.slug];
        return (
          <li key={c.slug} className="pop" style={{ "--i": i } as React.CSSProperties} onPointerEnter={(e) => move(e.currentTarget, c.color)} onPointerDown={(e) => move(e.currentTarget, c.color)} onFocus={(e) => move(e.currentTarget, c.color)}>
            <Link href={`/${c.slug}/`} onClick={onPick} className="group relative z-10 flex h-full min-h-24 flex-col items-center justify-center gap-1.5 rounded-2xl border px-0.5 py-2 text-center transition-transform active:scale-95">
              <span className="grid size-10 place-items-center rounded-xl transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:rotate-6" style={{ background: `color-mix(in oklab, ${c.color} 22%, transparent)`, color: c.color }}>
                <Icon className="size-5" aria-hidden />
              </span>
              <span className="max-w-full truncate text-xs font-medium leading-tight sm:text-sm">{c.name}</span>
              <span className="text-xs tabular-nums text-muted-foreground">{toolsIn(c.slug).length}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
