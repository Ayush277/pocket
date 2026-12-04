/* Adapted from Vengeance UI "border-beam", MIT © 2025-2026 Ashutoshx7. https://www.vengeanceui.com */
import { cn } from "@/lib/utils";

/** A light that travels around the edge of its parent, which must be positioned and rounded. */
export function BorderBeam({ duration = 9, delay = 0, className }: { duration?: number; delay?: number; className?: string }) {
  // The outer box clips the travelling light, which would otherwise widen the page on phones.
  return (
    <span aria-hidden className={cn("vg-beam-clip", className)}>
      <span className="vg-beam" style={{ "--vg-duration": `${duration}s`, "--vg-delay": `${delay}s` } as React.CSSProperties} />
    </span>
  );
}
