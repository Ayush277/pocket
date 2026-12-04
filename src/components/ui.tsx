import Link from "next/link";
import type { Tool } from "@/registry/tools";
import { getCategory } from "@/registry/categories";
import { FavoriteButton } from "./FavoriteButton";

export function PageTitle({ title, eyebrow, children }: { title: React.ReactNode; eyebrow?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <header className="mb-8">
      {eyebrow && <p className="eyebrow mb-3">{eyebrow}</p>}
      <h1 className="text-3xl font-semibold tracking-tight md:text-5xl">{title}</h1>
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

export function ToolGrid({ tools, glow = false }: { tools: Tool[]; glow?: boolean }) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {tools.map((t) => (
        <li key={t.slug} className={`relative rounded-2xl ${glow ? "uv-glow" : ""}`}>
          <Link href={`/tools/${t.slug}/`} className="card group block h-full p-4 pr-12 transition duration-200 hover:-translate-y-0.5 hover:border-ring/50">
            <span className="mb-3 block size-2 rounded-full" style={{ background: getCategory(t.category)?.color }} />
            <span className="block font-medium">{t.name}</span>
            <span className="mt-1 block text-sm text-muted-foreground">{t.description}</span>
          </Link>
          <FavoriteButton slug={t.slug} name={t.name} className="absolute right-2 top-2 text-muted-foreground hover:text-brand" />
        </li>
      ))}
    </ul>
  );
}
