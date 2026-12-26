"use client";

import {
  animate,
  motion,
  useInView,
  useMotionValue,
  useReducedMotion,
  useTransform,
} from "motion/react";
import { useEffect, useRef, useState } from "react";
import type { Doc } from "@/convex/_generated/dataModel";
import { PauseIcon, PlayIcon } from "./icons";
import { ToolPaths } from "./tool-shape";

type Category = Doc<"tools">["category"];
type Slot = { category: Category; x: number; y: number };

const SLOTS: Slot[] = [
  { category: "power-tools", x: 270, y: 105 },
  { category: "garden", x: 390, y: 105 },
  { category: "kitchen", x: 510, y: 105 },
  { category: "camping", x: 270, y: 245 },
  { category: "hand-tools", x: 390, y: 245 },
  { category: "other", x: 510, y: 245 },
];

/** The order tools go out in, so the eye does not just read along the rows. */
const ORDER = [4, 0, 5, 1, 3, 2];

const HOUSE = { x: 104, y: 420 };
/** Where a visiting tool rests: a little low, so the window stays visible. */
const FLOOR = HOUSE.y + 18;
const SIZE = 84;

const wayOut = ({ x, y }: Slot) =>
  `M${x} ${y} C${x + 20} ${y + 190} 330 480 ${HOUSE.x} ${FLOOR}`;
const wayBack = ({ x, y }: Slot) =>
  `M${HOUSE.x} ${FLOOR} C-40 380 10 40 150 60 C${x - 60} 75 ${x - 30} ${y - 40} ${x} ${y}`;

/** Puts a 48 by 48 tool drawing centred on a point of the stage. */
const placed = (x: number, y: number) =>
  `translate(${x - SIZE / 2} ${y - SIZE / 2}) scale(${SIZE / 48})`;

const wait = (seconds: number) =>
  new Promise((done) => setTimeout(done, seconds * 1000));

/**
 * What LendLoop is, in one picture: a tool leaves its outline on the board,
 * goes to a neighbour, and comes back to the same place.
 */
export function ShadowBoard() {
  const stage = useRef<HTMLDivElement>(null);
  const inView = useInView(stage, { amount: 0.4 });
  const reduced = useReducedMotion();
  const [paused, setPaused] = useState(false);
  const [turn, setTurn] = useState(0);

  const away = ORDER[turn % ORDER.length];
  const running = inView && !paused && !reduced;

  return (
    <div ref={stage} className="relative">
      <svg
        viewBox="0 0 600 500"
        role="img"
        aria-label="A board of tools. One leaves its outline, travels to a neighbour's house and comes back."
        className="w-full overflow-visible"
      >
        <defs>
          <pattern
            id="holes"
            width="20"
            height="20"
            patternUnits="userSpaceOnUse"
          >
            <circle cx="10" cy="10" r="1.6" fill="#fff" opacity="0.16" />
          </pattern>
        </defs>
        <rect
          x="190"
          y="20"
          width="400"
          height="310"
          rx="22"
          fill="#fff"
          opacity="0.06"
        />
        <rect
          x="190"
          y="20"
          width="400"
          height="310"
          rx="22"
          fill="url(#holes)"
        />

        {SLOTS.map(
          (slot, index) =>
            // The trip draws the tool that is away, and the outline it leaves.
            !(running && index === away) && (
              <g
                key={slot.category}
                transform={placed(slot.x, slot.y)}
                className="text-white [--tool-detail:var(--color-pine)]"
              >
                <ToolPaths category={slot.category} />
              </g>
            ),
        )}

        <g
          transform={`translate(${HOUSE.x - 64} ${HOUSE.y - 72}) scale(1.4)`}
          fill="var(--color-pine-dark)"
          stroke="#fff"
          strokeWidth="2.5"
          strokeLinejoin="round"
        >
          <path d="M64 24V10h11v23" />
          <path d="M6 42 46 8l40 34v42a4 4 0 0 1-4 4H10a4 4 0 0 1-4-4z" />
          <path d="M39 27h14v11H39z" />
        </g>

        {running && (
          <Trip
            key={turn}
            slot={SLOTS[away]}
            onHome={() => setTurn((n) => n + 1)}
          />
        )}
      </svg>
      <button
        onClick={() => setPaused(!paused)}
        aria-label={paused ? "Play animation" : "Pause animation"}
        className="absolute motion-reduce:hidden right-3 bottom-3 grid size-11 cursor-pointer place-items-center rounded-full text-white/70 transition-colors hover:bg-white/10 hover:text-white"
      >
        {paused ? <PlayIcon /> : <PauseIcon />}
      </button>
    </div>
  );
}

function Trip({ slot, onHome }: { slot: Slot; onHome: () => void }) {
  const out = useRef<SVGPathElement>(null);
  const back = useRef<SVGPathElement>(null);
  const x = useMotionValue(slot.x);
  const y = useMotionValue(slot.y);
  const scale = useMotionValue(1);
  const rotate = useMotionValue(0);
  const drawnOut = useMotionValue(0);
  const drawnBack = useMotionValue(0);
  const line = useMotionValue(1);
  // A line of no length still shows its round cap as a dot.
  const showOut = useTransform(drawnOut, (drawn) => (drawn > 0 ? 1 : 0));
  const gap = useTransform([drawnOut, drawnBack], ([left, home]: number[]) =>
    left > 0.02 && home < 0.98 ? 1 : 0,
  );
  const lit = useTransform([drawnOut, drawnBack], ([left, home]: number[]) =>
    left === 1 && home < 0.1 ? 1 : 0,
  );
  const showBack = useTransform(drawnBack, (drawn) => (drawn > 0 ? 1 : 0));

  useEffect(() => {
    let gone = false;
    let current: { stop: () => void } | undefined;

    /** Moves the tool along a path while the line is drawn behind it. */
    const travel = (path: SVGPathElement, drawn: typeof drawnOut) => {
      const length = path.getTotalLength();
      const controls = animate(0, 1, {
        duration: 1.9,
        ease: [0.45, 0, 0.2, 1],
        onUpdate: (progress) => {
          const point = path.getPointAtLength(progress * length);
          x.set(point.x);
          y.set(point.y);
          drawn.set(progress);
        },
      });
      current = controls;
      return controls;
    };

    async function go() {
      const steps = [
        () => wait(0.7),
        () => animate(scale, 1.12, { duration: 0.25 }),
        () => travel(out.current!, drawnOut),
        () => animate(scale, 0.72, { duration: 0.3 }),
        () => wait(0.8),
        () => animate(scale, 1.12, { duration: 0.3 }),
        () => travel(back.current!, drawnBack),
        () => {
          void animate(scale, 1, { duration: 0.2 });
          void animate(line, 0, { duration: 0.8 });
          return animate(rotate, [0, -12, 8, -4, 0], { duration: 0.9 });
        },
      ];
      for (const step of steps) {
        await step();
        if (gone) return;
      }
      onHome();
    }
    void go();

    return () => {
      gone = true;
      current?.stop();
    };
    // Each trip is mounted fresh with its own key and runs once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const stroke = {
    fill: "none",
    stroke: "var(--color-tape)",
    strokeWidth: 5,
    strokeLinecap: "round",
  } as const;

  return (
    <>
      <motion.g style={{ opacity: gap }}>
        <g transform={placed(slot.x, slot.y)} className="text-white/60">
          <ToolPaths category={slot.category} missing />
        </g>
      </motion.g>
      <motion.rect
        x={HOUSE.x - 8}
        y={HOUSE.y - 33}
        width="17"
        height="13"
        fill="var(--color-tape)"
        style={{ opacity: lit }}
      />
      <motion.g style={{ opacity: line }}>
        <motion.path
          ref={out}
          d={wayOut(slot)}
          {...stroke}
          style={{ pathLength: drawnOut, opacity: showOut }}
        />
        <motion.path
          ref={back}
          d={wayBack(slot)}
          {...stroke}
          style={{ pathLength: drawnBack, opacity: showBack }}
        />
      </motion.g>
      <motion.g style={{ x, y }}>
        <motion.g style={{ scale, rotate, transformOrigin: "50% 0%" }}>
          <g
            transform={placed(0, 0)}
            className="text-tape [--tool-detail:var(--color-pine)]"
          >
            <ToolPaths category={slot.category} />
          </g>
        </motion.g>
      </motion.g>
    </>
  );
}
