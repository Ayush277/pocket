/** The mark: a page tucked into a stitched pocket. public/icon.svg draws the same shape. */
export function Mark({ className = "size-10" }: { className?: string }) {
  return (
    <span aria-hidden className={`mark grid shrink-0 place-items-center ${className}`}>
      <svg viewBox="0 0 64 64" className="size-full">
        <rect x="21" y="9" width="21" height="26" rx="4" fill="#fff" opacity=".5" transform="rotate(-11 31.5 22)" />
        <g className="mark-page">
          <rect x="24" y="11" width="21" height="26" rx="4" fill="#fff" opacity=".85" transform="rotate(8 34.5 24)" />
          <path d="M30 16.500h10M29.500 21h7" fill="none" stroke="#f0552f" strokeWidth="2.200" strokeLinecap="round" transform="rotate(8 34.5 24)" />
        </g>
        <path d="M12 28a3 3 0 0 1 3-3h34a3 3 0 0 1 3 3v13.500a4 4 0 0 1-1.800 3.300L34.200 55a4 4 0 0 1-4.400 0L13.800 44.800A4 4 0 0 1 12 41.500z" fill="#fff" />
        <path d="M17.500 31v9.500L32 49.800l14.500-9.300V31" fill="none" stroke="#f0552f" strokeWidth="2.200" strokeLinecap="round" strokeDasharray="3.200 4.200" />
      </svg>
    </span>
  );
}

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <span className="logo flex items-center gap-2.5">
      <Mark className={compact ? "size-9" : "size-10"} />
      {!compact && (
        <span className="flex flex-col">
          <span className="logo-name text-[1.55rem] font-extrabold leading-none tracking-[-0.045em]">Pocket</span>
          <span className="mt-1 font-mono text-[9px] uppercase leading-none tracking-[0.24em] text-muted-foreground">Local toolbox</span>
        </span>
      )}
    </span>
  );
}
