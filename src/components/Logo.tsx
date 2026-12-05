/** The mark: a P whose counter is cut in the shape of a pocket. public/pocket-icon.svg draws the same shape. */
export function Mark({ className = "size-10" }: { className?: string }) {
  return (
    <span aria-hidden className={`mark grid shrink-0 place-items-center ${className}`}>
      <svg viewBox="0 0 64 64" className="size-full">
        <path fill="#fff" fillRule="evenodd" d="M19 14h16c9.400 0 16 6.400 16 15s-6.600 15-16 15h-6v7H19zM29 23v7.200c0 .8.400 1.500 1.100 1.900L35 35l4.900-2.900c.7-.4 1.100-1.100 1.100-1.900V23z" />
      </svg>
    </span>
  );
}

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <span className="flex items-center gap-2.5">
      <Mark className={compact ? "size-9" : "size-10"} />
      {!compact && (
        <span className="flex flex-col gap-1">
          <span className="text-[1.3rem] font-bold leading-none tracking-[-0.025em]">Pocket</span>
          <span className="text-[11px] leading-none text-muted-foreground">Private file tools</span>
        </span>
      )}
    </span>
  );
}
