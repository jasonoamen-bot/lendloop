import type { ReactNode } from "react";

const icon = (paths: ReactNode) =>
  function Icon({ className = "size-5" }: { className?: string }) {
    return (
      <svg
        viewBox="0 0 24 24"
        aria-hidden
        className={className}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {paths}
      </svg>
    );
  };

export const BoardIcon = icon(
  <path d="M4 4h6v7H4zM14 4h6v4h-6zM14 12h6v8h-6zM4 15h6v5H4z" />,
);
export const TagIcon = icon(
  <path d="M4 12V5a1 1 0 0 1 1-1h7l8 8-8 8zM8.5 8.5v.01" />,
);
export const OutIcon = icon(<path d="M7 17 17 7M9 7h8v8" />);
export const InboxIcon = icon(
  <path d="M4 13l2.5-8h11L20 13v6H4zM4 13h5a3 3 0 0 0 6 0h5" />,
);
export const ShieldIcon = icon(
  <path d="M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z" />,
);
export const PlusIcon = icon(<path d="M12 5v14M5 12h14" />);
export const PauseIcon = icon(<path d="M9 6v12M15 6v12" />);
export const PlayIcon = icon(<path d="M8 5l11 7-11 7z" />);
