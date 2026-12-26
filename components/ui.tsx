"use client";

import { AnimatePresence, motion, type Variants } from "motion/react";
import { useEffect, useRef, useState, type ReactNode } from "react";

const SPRING = { type: "spring", stiffness: 420, damping: 34 } as const;

export function PageTitle({
  title,
  children,
}: {
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
      <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
        {title}
      </h1>
      {children}
    </div>
  );
}

const TONES = {
  good: "bg-pine-tint text-pine-dark",
  wait: "bg-tape-tint text-tape-ink",
  bad: "bg-brick-tint text-brick",
  plain: "bg-paper text-muted",
  onBoard: "bg-card text-pine-dark",
};

export type Tone = keyof typeof TONES;

export function Tag({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <span
      className={`inline-block rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap transition-colors duration-300 ${TONES[tone]}`}
    >
      {children}
    </span>
  );
}

export function ErrorText({ children }: { children: string | null }) {
  return (
    <AnimatePresence initial={false}>
      {children && (
        <motion.p
          role="alert"
          className="text-sm font-medium text-brick"
          initial={{ opacity: 0, x: -6 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0 }}
        >
          {children}
        </motion.p>
      )}
    </AnimatePresence>
  );
}

const listMotion: Variants = {
  show: { transition: { staggerChildren: 0.04 } },
};

const itemMotion: Variants = {
  hidden: { opacity: 0, y: 14 },
  show: { opacity: 1, y: 0, transition: SPRING },
  gone: { opacity: 0, scale: 0.96, transition: { duration: 0.15 } },
};

/** A list entry. Arrives in turn, slides when others move, fades when gone. */
export function Item({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <motion.li
      layout="position"
      variants={itemMotion}
      exit="gone"
      transition={SPRING}
      className={className}
    >
      {children}
    </motion.li>
  );
}

/** Covers loading and empty as well, so no list is ever just blank. */
export function List<T>({
  items,
  empty,
  className = "grid gap-3",
  children,
}: {
  items: T[] | undefined;
  empty: string;
  className?: string;
  children: (item: T) => ReactNode;
}) {
  if (!items) {
    return (
      <div role="status" className={className}>
        <span className="sr-only">Loading</span>
        {[0, 1, 2].map((n) => (
          <div key={n} className="h-28 animate-pulse rounded-2xl bg-line/50" />
        ))}
      </div>
    );
  }
  if (items.length === 0) {
    return (
      <motion.p
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        className="pegboard rounded-2xl border border-dashed border-muted/50 px-6 py-12 text-center text-muted"
      >
        {empty}
      </motion.p>
    );
  }
  return (
    <motion.ul
      variants={listMotion}
      initial="hidden"
      animate="show"
      className={className}
    >
      <AnimatePresence>{items.map(children)}</AnimatePresence>
    </motion.ul>
  );
}

/** Render inside <AnimatePresence> so that closing is animated too. */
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
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      aria-label={title}
      className="fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none items-end justify-center bg-transparent open:flex sm:items-center sm:p-4"
    >
      <motion.div
        aria-hidden
        onClick={onClose}
        className="absolute inset-0 bg-ink/55"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2 }}
      />
      <motion.div
        className="relative w-full max-w-md rounded-t-3xl bg-card p-6 text-ink sm:rounded-3xl sm:p-7"
        initial={{ opacity: 0, y: 48 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 24, transition: { duration: 0.15 } }}
        transition={SPRING}
      >
        <h2 className="mb-5 font-display text-2xl font-bold">{title}</h2>
        {children}
      </motion.div>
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
    <motion.span
      initial={{ opacity: 0, x: -8 }}
      animate={{ opacity: 1, x: 0 }}
      className="flex flex-wrap items-center gap-2 text-sm"
    >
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
    </motion.span>
  );
}
