"use client";

/* Adapted from Vengeance UI "smooth-scroll", MIT © 2025-2026 Ashutoshx7. https://www.vengeanceui.com */
import Lenis from "lenis";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { useStore } from "@/lib/store";

/** Eases mouse-wheel scrolling. Touch screens keep their own momentum, which already feels right. */
export function SmoothScroll() {
  const { motion } = useStore();
  const path = usePathname();
  const lenis = useRef<Lenis | null>(null);

  useEffect(() => {
    if (!motion || matchMedia("(prefers-reduced-motion: reduce)").matches || !matchMedia("(pointer: fine)").matches) return;
    const instance = new Lenis({ autoRaf: true, allowNestedScroll: true, anchors: true });
    lenis.current = instance;
    return () => {
      instance.destroy();
      lenis.current = null;
    };
  }, [motion]);

  // A new page starts where the router put it, not where the last glide was heading.
  useEffect(() => lenis.current?.scrollTo(window.scrollY, { immediate: true, force: true }), [path]);

  return null;
}
