"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

export function PageTitle({
  title,
  children,
}: {
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
      {children}
    </div>
  );
}

const TONES = {
  good: "bg-pine-tint text-pine-dark",
  wait: "bg-amber-tint text-amber",
  bad: "bg-brick-tint text-brick",
  plain: "bg-paper text-muted",
};

export function Tag({
  tone,
  children,
}: {
  tone: keyof typeof TONES;
  children: ReactNode;
}) {
  return (
    <span
      className={`inline-block whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-semibold ${TONES[tone]}`}
    >
      {children}
    </span>
  );
}

export function ErrorText({ children }: { children: string | null }) {
  if (!children) return null;
  return (
    <p role="alert" className="text-sm font-medium text-brick">
      {children}
    </p>
  );
}

/** Shows loading and empty states so no list is ever just blank. */
export function List<T>({
  items,
  empty,
  className,
  children,
}: {
  items: T[] | undefined;
  empty: string;
  className?: string;
  children: (item: T) => ReactNode;
}) {
  if (!items) return <p className="text-muted">Loading</p>;
  if (items.length === 0) {
    return <p className="panel p-6 text-muted">{empty}</p>;
  }
  return <ul className={className ?? "grid gap-3"}>{items.map(children)}</ul>;
}

export function Dialog({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={onClose}
      aria-label={title}
      className="panel m-auto w-[min(28rem,calc(100vw-2rem))] p-6"
    >
      <h2 className="mb-4 text-lg font-bold">{title}</h2>
      {children}
    </dialog>
  );
}

/** Asks once more in place, for actions that cannot be undone. */
export function ConfirmButton({
  label,
  question,
  disabled,
  onConfirm,
}: {
  label: string;
  question: string;
  disabled?: boolean;
  onConfirm: () => void;
}) {
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <button
        className="button button-danger"
        disabled={disabled}
        onClick={() => setAsking(true)}
      >
        {label}
      </button>
    );
  }
  return (
    <span className="flex flex-wrap items-center gap-2 text-sm">
      {question}
      <button
        autoFocus
        className="button button-danger"
        disabled={disabled}
        onClick={() => {
          setAsking(false);
          onConfirm();
        }}
      >
        {label}
      </button>
      <button className="button button-quiet" onClick={() => setAsking(false)}>
        Keep
      </button>
    </span>
  );
}
