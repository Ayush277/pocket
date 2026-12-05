"use client";

import { Clock, House, Mail, PanelLeft, Search, Settings, Shield, Star } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { languages, useT, type Key } from "@/lib/i18n";
import { sealOldData } from "@/lib/recent";
import { repoUrl } from "@/lib/site";
import { update, useStore } from "@/lib/store";
import { categories, getCategory } from "@/registry/categories";
import { getTool, toolsIn } from "@/registry/tools";
import { BrandIcon, categoryIcons } from "../icons";
import { Logo } from "../Logo";
import { PageEffects } from "../motion/PageEffects";
import { SmoothScroll } from "../vengeance/smooth-scroll";
import { Commands, openSearch } from "./Commands";
import { Dock } from "./Dock";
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

function CategoryIcon({ slug, color }: { slug: keyof typeof categoryIcons; color: string }) {
  const Icon = categoryIcons[slug];
  return <Icon className="size-4 shrink-0" style={{ color }} aria-hidden />;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname().replace(/\/?$/, "/");
  const { collapsed, language } = useStore();
  const t = useT();
  useEffect(() => void (document.documentElement.lang = language), [language]);
  useEffect(() => void sealOldData(), []);

  const [, first = "", second = ""] = path.split("/");
  const tool = first === "tools" ? getTool(second) : undefined;
  const activeCategory = tool?.category ?? getCategory(first)?.slug;
  const page = [...main, ...secondary].find((i) => i.href === path);
  const title = tool?.name ?? getCategory(first)?.name ?? (page ? t(page.key) : "Not found");

  const label = collapsed ? "lg:sr-only" : "";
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
      <span aria-hidden className="ambient" />
      <Commands />
      <Offline />
      <SmoothScroll />
      <PageEffects />
      <aside aria-label="Main navigation" className={`sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r glass !bg-card/35 transition-[width] duration-300 lg:flex ${collapsed ? "lg:w-[4.25rem]" : ""}`}>
        <div className="flex h-16 items-center justify-between gap-2 border-b px-4">
          <Link href="/" aria-label="Pocket home" className={collapsed ? "hidden" : ""}><Logo /></Link>
          <button type="button" onClick={() => update(() => ({ collapsed: !collapsed }))} aria-expanded={!collapsed} aria-label="Collapse sidebar" className={`rounded-md p-1.5 text-muted-foreground hover:bg-accent ${collapsed ? "mx-auto" : ""}`}>
            <PanelLeft className="size-4" />
          </button>
        </div>
        <nav data-lenis-prevent className="flex-1 space-y-0.5 overflow-y-auto overscroll-contain p-3">
          <button type="button" onClick={openSearch} title={t("search")} className="mb-3 flex h-10 w-full items-center gap-2 rounded-full border bg-muted/40 px-3 text-sm text-muted-foreground hover:bg-accent">
            <Search className="size-4 shrink-0" aria-hidden />
            <span className={`flex-1 truncate text-left ${label}`}>{t("search")}</span>
            <kbd className={`rounded border px-1.5 text-[10px] ${label}`}>⌘K</kbd>
          </button>
          {main.map(item)}
          <p className={`eyebrow px-2.5 pb-1 pt-5 ${label}`}>{t("tools")}</p>
          {categories.map((c) => (
            <div key={c.slug}>
              <Link href={`/${c.slug}/`} title={c.name} className={row(activeCategory === c.slug)}>
                <CategoryIcon slug={c.slug} color={c.color} />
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
        <header className="sticky top-0 z-20 flex h-16 items-center gap-2 border-b glass !bg-background/55 px-4 pt-[env(safe-area-inset-top)]">
          <Link href="/" aria-label="Pocket home" className="shrink-0 lg:hidden"><Logo compact={path !== "/"} /></Link>
          <p key={title} className={`slide-in min-w-0 flex-1 truncate text-sm font-medium ${path === "/" ? "max-lg:sr-only max-lg:!flex-none" : ""}`}>{title}</p>
          {path === "/" && <span aria-hidden className="flex-1 lg:hidden" />}
          <p className="eyebrow hidden xl:block">⌘K search · ⌘O open · ⌘V paste</p>
          <span className="hidden items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium sm:flex"><span className="size-1.5 rounded-full bg-ok" /> {t("local")}</span>
          <select aria-label={t("language")} value={language} onChange={(e) => update(() => ({ language: e.target.value }))} className="input !w-auto !rounded-full !py-1.5 !text-xs max-sm:!hidden">
            {languages.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
          </select>
          <ThemeToggle />
          <a href={repoUrl} target="_blank" rel="noreferrer" aria-label="Source code on GitHub" className="btn !rounded-full !px-2.5"><BrandIcon name="GitHub" /></a>
        </header>
        <main id="content" className="mx-auto w-full max-w-5xl flex-1 px-4 pb-32 pt-8 md:px-8 lg:pb-12">
          <div key={path} className="page-enter">{children}</div>
        </main>
      </div>
      <Dock />
    </div>
  );
}
