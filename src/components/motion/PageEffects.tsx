"use client";

import { ArrowUp } from "lucide-react";
import { motion, useScroll, useSpring } from "motion/react";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useStore } from "@/lib/store";

/** Sections glide in as they scroll into view, cards light up under the pointer, and a bar shows progress. */
export function PageEffects() {
  const path = usePathname();
  const { motion: animate } = useStore();
  const { scrollY, scrollYProgress } = useScroll();
  const width = useSpring(scrollYProgress, { stiffness: 140, damping: 28 });
  const [far, setFar] = useState(false);

  useEffect(() => scrollY.on("change", (y) => setFar(y > 700)), [scrollY]);
  useEffect(() => void (document.documentElement.dataset.motion = animate ? "on" : "off"), [animate]);

  useEffect(() => {
    if (!animate || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // Only what is below the fold is hidden, so nothing flashes and the page reads fine without scripts.
    const waiting = [...document.querySelectorAll<HTMLElement>("main section, [data-reveal]")].filter((e) => e.getBoundingClientRect().top > innerHeight * 0.92);
    const watcher = new IntersectionObserver(
      (entries) => entries.forEach((e) => {
        if (!e.isIntersecting) return;
        e.target.setAttribute("data-shown", "");
        watcher.unobserve(e.target);
      }),
      { rootMargin: "0px 0px -5% 0px" },
    );
    for (const e of waiting) {
      e.setAttribute("data-hidden", "");
      watcher.observe(e);
    }
    return () => {
      watcher.disconnect();
      for (const e of waiting) {
        e.removeAttribute("data-hidden");
        e.removeAttribute("data-shown");
      }
    };
  }, [path, animate]);

  useEffect(() => {
    const glow = (e: PointerEvent) => {
      const card = (e.target as Element).closest?.<HTMLElement>(".spot");
      if (!card) return;
      const box = card.getBoundingClientRect();
      card.style.setProperty("--x", `${e.clientX - box.left}px`);
      card.style.setProperty("--y", `${e.clientY - box.top}px`);
    };
    addEventListener("pointermove", glow, { passive: true });
    return () => removeEventListener("pointermove", glow);
  }, []);

  return (
    <>
      <motion.div aria-hidden className="fixed inset-x-0 top-0 z-40 h-0.5 origin-left bg-brand" style={{ scaleX: width }} />
      <button
        type="button"
        aria-label="Back to top"
        tabIndex={far ? 0 : -1}
        onClick={() => scrollTo({ top: 0, behavior: animate ? "smooth" : "auto" })}
        className={`btn fixed right-4 z-20 !size-11 !rounded-full !p-0 shadow-lg transition duration-300 bottom-[calc(6rem+env(safe-area-inset-bottom))] lg:bottom-6 ${far ? "" : "pointer-events-none translate-y-4 opacity-0"}`}
      >
        <ArrowUp className="size-4" />
      </button>
    </>
  );
}
