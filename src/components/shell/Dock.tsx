"use client";

/* Thumb-reach bar for phones and tablets, in the spirit of Vengeance UI's glass dock. */
import { Clock, House, LayoutGrid, Mail, Search, Settings, Shield, Star, X } from "lucide-react";
import { motion, useDragControls } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { languages, useT, type Key } from "@/lib/i18n";
import { repoUrl } from "@/lib/site";
import { update, useStore } from "@/lib/store";
import { BrandIcon } from "../icons";
import { CategoryGrid } from "../vengeance/category-grid";
import { SocialLinks } from "../vengeance/social-flip";
import { openSearch } from "./Commands";

export const openMenu = () => dispatchEvent(new Event("pocket:menu"));

export function Dock() {
  const path = usePathname().replace(/\/?$/, "/");
  const t = useT();
  const { language } = useStore();
  const sheet = useRef<HTMLDialogElement>(null);
  const drag = useDragControls();
  const [round, setRound] = useState(0);

  const close = () => sheet.current?.close();
  useEffect(() => {
    const open = () => {
      setRound((r) => r + 1);
      sheet.current?.showModal();
    };
    addEventListener("pocket:menu", open);
    return () => removeEventListener("pocket:menu", open);
  }, []);
  useEffect(close, [path]);

  const tab = (href: string, key: Key, Icon: typeof House) => {
    const on = path === href;
    return (
      <Link href={href} aria-current={on ? "page" : undefined} className="dock-item">
        {on && <motion.span layoutId="dock-pill" className="absolute inset-0 rounded-xl bg-accent" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
        <Icon className="relative size-5" aria-hidden />
        <span className="relative">{t(key)}</span>
      </Link>
    );
  };

  return (
    <>
      <nav aria-label="Quick navigation" className="fixed inset-x-0 bottom-0 z-30 px-3 pb-[max(0.6rem,env(safe-area-inset-bottom))] lg:hidden">
        <div className="mx-auto grid max-w-md grid-cols-5 items-center gap-1 rounded-2xl border glass !bg-card/85 p-1.5 shadow-2xl">
          {tab("/", "home", House)}
          <button type="button" onClick={openMenu} aria-haspopup="dialog" className="dock-item">
            <LayoutGrid className="size-5" aria-hidden />
            <span>{t("tools")}</span>
          </button>
          <button type="button" onClick={openSearch} aria-label={t("search")} className="mx-auto grid size-14 -translate-y-3 place-items-center rounded-full bg-primary text-primary-foreground shadow-xl ring-4 ring-background transition-transform active:scale-90">
            <Search className="size-6" aria-hidden />
          </button>
          {tab("/favorites/", "favorites", Star)}
          {tab("/recent/", "recent", Clock)}
        </div>
      </nav>

      <dialog ref={sheet} aria-label={t("menu")} onClick={(e) => e.target === sheet.current && close()} className="sheet">
        <motion.div
          key={round}
          drag="y"
          dragControls={drag}
          dragListener={false}
          dragConstraints={{ top: 0, bottom: 0 }}
          dragElastic={{ top: 0, bottom: 0.6 }}
          onDragEnd={(_, info) => (info.offset.y > 110 || info.velocity.y > 600) && close()}
          initial={{ y: "100%" }}
          animate={{ y: 0 }}
          transition={{ type: "spring", stiffness: 320, damping: 34 }}
          className="glass flex max-h-[85dvh] flex-col rounded-t-3xl border-t !bg-card/90"
        >
          <div onPointerDown={(e) => drag.start(e)} className="touch-none px-5 pb-2 pt-3">
            <span aria-hidden className="mx-auto block h-1.5 w-12 rounded-full bg-muted-foreground/30" />
            <div className="mt-2 flex items-center justify-between">
              <h2 className="text-lg font-semibold">{t("menu")}</h2>
              <button type="button" onClick={close} aria-label={t("close")} className="btn !size-11 !rounded-full !p-0"><X className="size-5" /></button>
            </div>
          </div>
          <div data-lenis-prevent className="space-y-5 overflow-y-auto overscroll-contain px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
            <CategoryGrid compact onPick={close} />
            <div className="grid grid-cols-3 gap-2.5">
              {([["/contact/", "contact", Mail], ["/privacy/", "privacy", Shield], ["/settings/", "settings", Settings]] as const).map(([href, key, Icon]) => (
                <Link key={href} href={href} onClick={close} className="btn !min-h-12 !px-2"><Icon className="size-4" aria-hidden /> <span className="truncate">{t(key)}</span></Link>
              ))}
            </div>
            <div className="flex gap-2.5">
              <select aria-label={t("language")} value={language} onChange={(e) => update(() => ({ language: e.target.value }))} className="input !min-h-12">
                {languages.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
              </select>
              <a href={repoUrl} target="_blank" rel="noreferrer" className="btn !min-h-12 shrink-0"><BrandIcon name="GitHub" /> {t("openSource")}</a>
            </div>
            <SocialLinks />
          </div>
        </motion.div>
      </dialog>
    </>
  );
}
