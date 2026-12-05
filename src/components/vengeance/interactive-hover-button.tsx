/* Adapted from Vengeance UI "interactive-hover-button", MIT © 2025-2026 Ashutoshx7. https://www.vengeanceui.com */
import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";

export function InteractiveHoverButton({ children, className, ...props }: React.ComponentProps<"button">) {
  return (
    <button type="button" className={cn("group relative min-h-11 overflow-hidden rounded-full border border-transparent bg-primary px-6 py-2 text-sm font-semibold text-primary-foreground active:scale-[.98]", className)} {...props}>
      <span className="flex items-center justify-center gap-2.5">
        <span className="size-2 rounded-full bg-brand transition-transform duration-500 group-hover:scale-[100]" />
        <span className="transition duration-300 group-hover:translate-x-12 group-hover:opacity-0">{children}</span>
      </span>
      <span aria-hidden className="absolute inset-0 z-10 flex translate-x-12 items-center justify-center gap-2 text-brand-foreground opacity-0 transition duration-300 group-hover:translate-x-0 group-hover:opacity-100">
        {children} <ArrowRight className="size-4" />
      </span>
    </button>
  );
}
