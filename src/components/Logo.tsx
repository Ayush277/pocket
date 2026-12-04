export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <span className="flex items-center gap-2.5">
      <span aria-hidden className="relative grid size-8 shrink-0 place-items-center rounded-lg border bg-card text-base font-bold">
        P<span className="sr-only">ocket</span>
        <span className="absolute ml-4 mt-0.5 h-3.5 w-0.5 rounded-full bg-brand animate-caret-blink" />
      </span>
      {!compact && <span className="text-lg font-semibold tracking-tight">Pocket</span>}
    </span>
  );
}
