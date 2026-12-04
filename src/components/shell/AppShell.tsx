"use client";

import { Clock, House, Mail, Menu, PanelLeft, Search, Settings, Shield, Star, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { languages, useT, type Key } from "@/lib/i18n";
import { repoUrl } from "@/lib/site";
import { update, useStore } from "@/lib/store";
import { categories, getCategory } from "@/registry/categories";
import { getTool, toolsIn } from "@/registry/tools";
import { Logo } from "../Logo";
import { Commands, openSearch } from "./Commands";
import { Offline } from "./Offline";
import { ThemeToggle } from "./ThemeControls";

const main = [
  { href: "/", key: "home" as Key, icon: House },
  { href: "/recent/", key: "recent" as Key, icon: Clock },
  { href: "/favorites/", key: "favorites" as Key, icon: Star },
];
const secondary = [
  { href: "/contact/", key: "contact" as Key, icon: Mail },
  { href: "/privacy/", key: "privacy" as Key, icon: Shield },
  { href: "/settings/", key: "settings" as Key, icon: Settings },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname().replace(/\/?$/, "/");
  const [open, setOpen] = useState(false);
  const { collapsed, language } = useStore();
  const t = useT();
  useEffect(() => void (document.documentElement.lang = language), [language]);

  const [, first = "", second = ""] = path.split("/");
  const tool = first === "tools" ? getTool(second) : undefined;
  const activeCategory = tool?.category ?? getCategory(first)?.slug;
  const page = [...main, ...secondary].find((i) => i.href === path);
  const title = tool?.name ?? getCategory(first)?.name ?? (page ? t(page.key) : "Not found");

  const label = collapsed ? "md:sr-only" : "";
  const row = (active: boolean) =>
    `relative flex items-center gap-3 rounded-lg px-2.5 py-2 text-sm transition-colors ${
      active ? "bg-accent text-foreground font-medium before:absolute before:left-0 before:h-4 before:w-0.5 before:rounded-full before:bg-brand" : "text-muted-foreground hover:bg-accent/60 hover:text-foreground"
    }`;

  const item = ({ href, key, icon: Icon }: (typeof main)[number]) => (
    <Link key={href} href={href} title={t(key)} aria-current={path === href ? "page" : undefined} className={row(path === href)}>
      <Icon className="size-4 shrink-0" />
      <span className={label}>{t(key)}</span>
    </Link>
  );

  return (
    <div className="flex min-h-dvh">
      <a href="#content" className="btn sr-only focus:not-sr-only focus:!fixed focus:left-2 focus:top-2 focus:z-50">Skip to content</a>
      <Commands />
      <Offline />
      {open && <div className="fixed inset-0 z-20 bg-black/60 md:hidden" onClick={() => setOpen(false)} />}
      <aside
        aria-label="Main navigation"
        onClick={(e) => (e.target as HTMLElement).closest("a") && setOpen(false)}
        className={`fixed inset-y-0 left-0 z-30 flex w-64 flex-col border-r bg-background md:visible md:sticky md:top-0 md:h-dvh md:translate-x-0 ${
          open ? "" : "invisible -translate-x-full"
        } ${collapsed ? "md:w-[4.25rem]" : ""}`}
      >
        <div className="flex h-16 items-center justify-between gap-2 border-b px-4">
          <Link href="/" aria-label="Pocket home" className={collapsed ? "md:hidden" : ""}><Logo /></Link>
          <button type="button" onClick={() => update(() => ({ collapsed: !collapsed }))} aria-expanded={!collapsed} aria-label="Collapse sidebar" className={`hidden rounded-md p-1.5 text-muted-foreground hover:bg-accent md:block ${collapsed ? "mx-auto" : ""}`}>
            <PanelLeft className="size-4" />
          </button>
          <button type="button" onClick={() => setOpen(false)} aria-label="Close menu" className="p-1 md:hidden"><X className="size-5" /></button>
        </div>
        <nav className="flex-1 space-y-0.5 overflow-y-auto p-3">
          <button type="button" onClick={() => { setOpen(false); openSearch(); }} title={t("search")} className="mb-3 flex h-10 w-full items-center gap-2 rounded-full border bg-muted/40 px-3 text-sm text-muted-foreground hover:bg-accent">
            <Search className="size-4 shrink-0" aria-hidden />
            <span className={`flex-1 truncate text-left ${label}`}>{t("search")}</span>
            <kbd className={`rounded border px-1.5 text-[10px] ${label}`}>⌘K</kbd>
          </button>
          {main.map(item)}
          <p className={`eyebrow px-2.5 pb-1 pt-5 ${label}`}>{t("tools")}</p>
          {categories.map((c) => (
            <div key={c.slug}>
              <Link href={`/${c.slug}/`} title={c.name} className={row(activeCategory === c.slug)}>
                <span className="grid size-4 shrink-0 place-items-center"><span className="size-2 rounded-full" style={{ background: c.color }} /></span>
                <span className={`flex-1 ${label}`}>{c.name}</span>
                <span className={`text-xs tabular-nums opacity-60 ${label}`}>{toolsIn(c.slug).length}</span>
              </Link>
              {activeCategory === c.slug && !collapsed && (
                <div className="ml-4 border-l pl-2">
                  {[...(tool ? [tool] : []), ...toolsIn(c.slug).filter((x) => x.slug !== tool?.slug)].slice(0, 5).map((x) => (
                    <Link key={x.slug} href={`/tools/${x.slug}/`} className={row(tool?.slug === x.slug)}>{x.name}</Link>
                  ))}
                  <Link href={`/${c.slug}/`} className="eyebrow block px-2.5 py-1.5">All {toolsIn(c.slug).length} →</Link>
                </div>
              )}
            </div>
          ))}
        </nav>
        <div className="space-y-0.5 border-t p-3">{secondary.map(item)}</div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-10 flex h-16 items-center gap-2 border-b bg-background/80 px-4 backdrop-blur-md">
          <button type="button" onClick={() => setOpen(true)} aria-label="Open menu" className="btn !px-2.5 md:hidden"><Menu className="size-4" /></button>
          <p className="min-w-0 flex-1 truncate text-sm font-medium">{title}</p>
          <p className="eyebrow hidden xl:block">⌘K search · ⌘O open · ⌘V paste</p>
          <button type="button" onClick={openSearch} aria-label={t("search")} className="btn !px-2.5 md:hidden"><Search className="size-4" /></button>
          <span className="hidden items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium sm:flex"><span className="size-1.5 rounded-full bg-ok" /> {t("local")}</span>
          <select aria-label={t("language")} value={language} onChange={(e) => update(() => ({ language: e.target.value }))} className="input !w-auto !rounded-full !py-1.5 !text-xs">
            {languages.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
          </select>
          <ThemeToggle />
          <a href={repoUrl} target="_blank" rel="noreferrer" aria-label="Source code on GitHub" className="btn hidden !rounded-full !px-2.5 sm:inline-flex">
            <svg viewBox="0 0 16 16" className="size-4 fill-current" aria-hidden><path d="M8 0a8 8 0 0 0-2.53 15.59c.4.07.55-.17.55-.38v-1.33c-2.22.48-2.69-1.07-2.69-1.07-.36-.92-.89-1.17-.89-1.17-.73-.5.05-.49.05-.49.81.06 1.23.83 1.23.83.72 1.22 1.87.87 2.33.66.07-.52.28-.87.5-1.07-1.77-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.83-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82a7.6 7.6 0 0 1 4 0c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.52.56.82 1.28.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48v2.2c0 .21.15.46.55.38A8 8 0 0 0 8 0Z" /></svg>
          </a>
        </header>
        <main id="content" className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 md:px-8">{children}</main>
      </div>
    </div>
  );
}
