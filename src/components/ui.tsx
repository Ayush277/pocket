import Link from "next/link";
import { Fragment } from "react";
import type { Tool } from "@/registry/tools";
import { getCategory } from "@/registry/categories";
import { FavoriteButton } from "./FavoriteButton";
import { categoryIcons } from "./icons";

export function PageTitle({ title, eyebrow, children }: { title: React.ReactNode; eyebrow?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <header className="mb-8">
      {eyebrow && <p className="eyebrow mb-3">{eyebrow}</p>}
      <h1 className="text-3xl font-semibold tracking-tight md:text-5xl">
        {typeof title === "string" ? title.split(" ").map((word, i) => <Fragment key={i}>{i > 0 && " "}<span className="word" style={{ "--i": i } as React.CSSProperties}>{word}</span></Fragment>) : title}
      </h1>
      {children && <p className="mt-3 max-w-xl text-muted-foreground">{children}</p>}
    </header>
  );
}

export function Section({ title, children }: { title: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="mt-12">
      <h2 className="mb-4 text-lg font-semibold tracking-tight">{title}</h2>
      {children}
    </section>
  );
}

export function Empty({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="card border-dashed p-8 text-center">
      <p className="font-medium">{title}</p>
      <p className="mt-1 text-sm text-muted-foreground">{children}</p>
    </div>
  );
}

function ToolIcon({ category }: { category: Tool["category"] }) {
  const Icon = categoryIcons[category];
  const color = getCategory(category)?.color;
  return (
    <span aria-hidden className="mb-2.5 grid size-9 place-items-center rounded-xl transition-transform duration-300 group-hover:-rotate-6 group-hover:scale-110" style={{ background: `color-mix(in oklab, ${color} 20%, transparent)`, color }}>
      <Icon className="size-4" />
    </span>
  );
}

export function ToolGrid({ tools, glow = false }: { tools: Tool[]; glow?: boolean }) {
  return (
    <ul className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-3">
      {tools.map((t, i) => (
        <li key={t.slug} className={`pop relative rounded-2xl ${glow ? "uv-glow" : ""}`} style={{ "--i": i } as React.CSSProperties}>
          <Link href={`/tools/${t.slug}/`} className="card spot group block h-full p-3 transition duration-200 hover:-translate-y-1 hover:border-ring/50 hover:shadow-lg active:scale-[.97] sm:p-4 sm:pr-12" style={{ "--tint": getCategory(t.category)?.color } as React.CSSProperties}>
            <ToolIcon category={t.category} />
            <span className="block text-sm font-medium sm:text-base">{t.name}</span>
            <span className="mt-1 line-clamp-2 text-xs text-muted-foreground sm:line-clamp-none sm:text-sm">{t.description}</span>
          </Link>
          <FavoriteButton slug={t.slug} name={t.name} className="absolute right-1.5 top-1.5 text-muted-foreground transition hover:text-brand active:scale-125 sm:right-2 sm:top-2" />
        </li>
      ))}
    </ul>
  );
}
