/** The two rings of "Loop" are linked: what goes out comes back. */
export function Logo({ onDark = false }: { onDark?: boolean }) {
  const ring = { cy: 14, r: 8.5, fill: "none", strokeWidth: 4.5 };
  return (
    <span
      role="img"
      aria-label="LendLoop"
      className="inline-flex items-baseline font-display text-2xl font-bold tracking-tight"
    >
      <span aria-hidden>LendL</span>
      <svg
        viewBox="0 0 36 24"
        aria-hidden
        className="mx-px h-[0.74em] translate-y-[0.1em] overflow-visible"
      >
        <circle {...ring} cx="11" stroke="currentColor" className="ring-left" />
        <circle
          {...ring}
          cx="25"
          stroke={onDark ? "var(--color-tape)" : "var(--color-pine)"}
          className="ring-right"
        />
        {/* The first ring passes back over the second, which links them. */}
        <path
          d="M18.36 9.75A8.5 8.5 0 0 1 19.5 14"
          fill="none"
          stroke="currentColor"
          strokeWidth="4.5"
          className="ring-link"
        />
      </svg>
      <span aria-hidden>p</span>
    </span>
  );
}
