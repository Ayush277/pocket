"use client";

/* Adapted from Vengeance UI "stats-counter", MIT © 2025-2026 Ashutoshx7. https://www.vengeanceui.com */
import { animate, useInView, useReducedMotion } from "motion/react";
import { useEffect, useRef } from "react";

export function StatsCounter({ value }: { value: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const seen = useInView(ref, { once: true });
  const still = useReducedMotion();
  useEffect(() => {
    if (!seen || still || !value) return;
    const run = animate(0, value, { duration: 1.4, ease: [0.22, 1, 0.36, 1], onUpdate: (v) => ref.current && (ref.current.textContent = String(Math.round(v))) });
    return () => run.stop();
  }, [seen, still, value]);
  // The real number is in the page from the start, so it reads correctly without scripts.
  return <span ref={ref} className="tabular-nums">{value}</span>;
}
