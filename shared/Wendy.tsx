"use client";

import { memo, useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import {
  DEFAULT_SPOT,
  WENDY_SIZE,
  floatWendyTo,
  getWendySpot,
  wendyCenter,
  setWendySpot,
  subscribeWendy,
  wendyAtHome,
  wendyHome,
  wendyPlaced,
} from "@/lib/wendy";
import { clearSpot, thingsToAvoid } from "@/lib/wendySpot";
import { nextWendyFact } from "@/lib/wendyFacts";
import { useSettings } from "./useSettings";

const SIZE = WENDY_SIZE;
type Line = { text: string; ms: number };
/** Her hello, in order, and how long each line stays up (ms). */
const GREETING: Line[] = [
  { text: "Welcome to Endigo", ms: 3600 },
  { text: "My name's Wendy", ms: 3600 },
];
/** Every so often (ms) she shares a fact: the first a little after arriving, then at random gaps. */
const FIRST_FACT: [number, number] = [35_000, 60_000];
const FACT_GAP: [number, number] = [70_000, 150_000];
const between = ([lo, hi]: [number, number]) => lo + Math.random() * (hi - lo);
/** Long enough to read: about 45 ms a character, 3.5 to 9 seconds. */
const readMs = (text: string) => Math.min(9000, Math.max(3500, 1500 + text.length * 45));
/** A press that moves less than this (px) is a tap, not a drag. */
const DRAG_SLOP = 5;
/** How much of her speed she keeps each 1/60 s after being let go (lower = stops sooner). */
const GLIDE_FRICTION = 0.93;
/** How much speed she keeps when she bumps into the edge of the screen. */
const EDGE_BOUNCE = 0.45;
/** Throws slower than this (px per ms) just stop where they are let go. */
const MIN_THROW = 0.15;
/** How long she takes to float out of the way of text (ms): a little longer for a longer trip. */
const floatMs = (distance: number) => Math.min(1600, 800 + distance * 1.5);

/**
 * Wendy, a little antlered skull spirit who floats over the game.
 * Drag her anywhere (she remembers the spot). She says hello once, the first time,
 * and again whenever she's tapped.
 *
 * `screen` names what the page is showing. Each time it changes, if she's in the way of any
 * text she floats to the nearest clear spot. In between she stays wherever the player puts her.
 */
export const Wendy = memo(function Wendy({ quiet = false, screen }: { quiet?: boolean; screen: string }) {
  const spot = useSyncExternalStore(subscribeWendy, getWendySpot, () => DEFAULT_SPOT);
  const { motion } = useSettings();
  const [line, setLine] = useState<string | null>(null);
  const timers = useRef<number[]>([]);
  const drag = useRef<{ id: number; x0: number; y0: number; moved: boolean } | null>(null);
  const justDragged = useRef(false);
  /** Recent pointer positions while dragging, to work out how fast she was thrown. */
  const trail = useRef<{ t: number; x: number; y: number }[]>([]);
  const glide = useRef<number | null>(null);

  const stopGlide = () => {
    if (glide.current !== null) cancelAnimationFrame(glide.current);
    glide.current = null;
  };
  // Stop any glide if she's removed from the page.
  useEffect(() => stopGlide, []);

  /** Say these lines one after another (replacing anything she was saying). */
  const speak = (lines: Line[], delay = 0) => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    let at = delay;
    lines.forEach((l) => {
      timers.current.push(window.setTimeout(() => setLine(l.text), at));
      at += l.ms;
    });
    timers.current.push(window.setTimeout(() => setLine(null), at));
  };
  const greet = (delay = 0) => speak(GREETING, delay);
  const greetRef = useRef(greet);
  useEffect(() => {
    greetRef.current = greet;
  });

  /** Float to the nearest spot that's clear of text (from home, beside the title's "?", when it's there). */
  const keepClear = () => {
    // Being held: the player decides where she goes.
    if (drag.current?.moved) return;
    const { innerWidth: vw, innerHeight: vh } = window;
    const from = wendyCenter(getWendySpot(), vw, vh);
    const to = clearSpot(wendyHome() ?? from, thingsToAvoid(), vw, vh);
    const distance = Math.hypot(to.x - from.x, to.y - from.y);
    if (wendyPlaced() && distance < 1) return;
    stopGlide();
    const at = (k: number) =>
      floatWendyTo({ x: (from.x + (to.x - from.x) * k) / vw, y: (from.y + (to.y - from.y) * k) / vh });
    const calm = !motion || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // Her very first spot after the page loads isn't a move.
    if (calm || !wendyPlaced()) return at(1);
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - start) / floatMs(distance)));
      // Starts and stops gently.
      at(t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);
      glide.current = t < 1 ? requestAnimationFrame(step) : null;
    };
    glide.current = requestAnimationFrame(step);
  };
  const keepClearRef = useRef(keepClear);
  useEffect(() => {
    keepClearRef.current = keepClear;
  });

  // Whenever the screen changes, once the new one is laid out.
  useEffect(() => {
    const id = requestAnimationFrame(() => keepClearRef.current());
    return () => cancelAnimationFrame(id);
  }, [screen]);

  // Fonts and layout can shift for a moment after loading, and turning a phone moves everything.
  // (Only the width: phones change the height on every scroll, as the address bar hides.)
  useEffect(() => {
    let live = true;
    document.fonts?.ready.then(() => live && keepClearRef.current());
    const settle = window.setTimeout(() => keepClearRef.current(), 400);
    let width = window.innerWidth;
    const onResize = () => {
      if (window.innerWidth === width) return;
      width = window.innerWidth;
      keepClearRef.current();
    };
    window.addEventListener("resize", onResize);
    return () => {
      live = false;
      clearTimeout(settle);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  // Every time the game loads (or is refreshed), she says hello again after a moment.
  useEffect(() => {
    greetRef.current(1200);
    const pending = timers.current;
    return () => pending.forEach(clearTimeout);
  }, []);

  // Now and then: "Did you know…" and a fact. Never while a round is being played (quiet),
  // and never over the top of something she's already saying.
  const speaking = useRef(false);
  useEffect(() => {
    speaking.current = line !== null;
  }, [line]);
  const speakRef = useRef(speak);
  useEffect(() => {
    speakRef.current = speak;
  });
  useEffect(() => {
    if (quiet) {
      // A round just started: stop mid-sentence so she doesn't distract.
      timers.current.forEach(clearTimeout);
      timers.current = [];
      const hush = window.setTimeout(() => setLine(null), 0);
      return () => clearTimeout(hush);
    }
    let id = 0;
    const plan = (wait: number) => {
      id = window.setTimeout(() => {
        if (!speaking.current && document.visibilityState === "visible") {
          const fact = nextWendyFact();
          speakRef.current([
            { text: "Did you know…", ms: 1800 },
            { text: fact, ms: readMs(fact) },
          ]);
        }
        plan(between(FACT_GAP));
      }, wait);
    };
    plan(between(FIRST_FACT));
    return () => clearTimeout(id);
  }, [quiet]);

  const moveTo = (clientX: number, clientY: number) =>
    setWendySpot({ x: clientX / window.innerWidth, y: clientY / window.innerHeight });

  /** After a throw she keeps drifting, slowing down, and bounces softly off the screen's edges. */
  const startGlide = (x0: number, y0: number, vx0: number, vy0: number) => {
    stopGlide();
    let x = x0;
    let y = y0;
    let vx = vx0;
    let vy = vy0;
    let last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(now - last, 40);
      last = now;
      const keep = Math.pow(GLIDE_FRICTION, dt / 16.7);
      vx *= keep;
      vy *= keep;
      x += vx * dt;
      y += vy * dt;
      const pad = SIZE / 2 + 8;
      const maxX = window.innerWidth - pad;
      const maxY = window.innerHeight - pad;
      if (x < pad || x > maxX) {
        x = Math.min(maxX, Math.max(pad, x));
        vx = -vx * EDGE_BOUNCE;
      }
      if (y < pad || y > maxY) {
        y = Math.min(maxY, Math.max(pad, y));
        vy = -vy * EDGE_BOUNCE;
      }
      const moving = Math.hypot(vx, vy) > 0.02;
      moveTo(x, y);
      glide.current = moving ? requestAnimationFrame(step) : null;
    };
    glide.current = requestAnimationFrame(step);
  };

  const onPointerDown = (e: PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    stopGlide();
    trail.current = [{ t: e.timeStamp, x: e.clientX, y: e.clientY }];
    justDragged.current = false;
    drag.current = { id: e.pointerId, x0: e.clientX, y0: e.clientY, moved: false };
  };
  const onPointerMove = (e: PointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    if (!d.moved && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < DRAG_SLOP) return;
    d.moved = true;
    // Keep only the last ~100 ms of movement: that's the speed she's thrown at.
    trail.current.push({ t: e.timeStamp, x: e.clientX, y: e.clientY });
    while (trail.current.length > 2 && e.timeStamp - trail.current[0].t > 100) trail.current.shift();
    moveTo(e.clientX, e.clientY);
  };
  const onPointerUp = (e: PointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    // Don't keep keyboard focus after a tap or drag: Enter must still submit words, not make her talk.
    e.currentTarget.blur();
    if (!d.moved) return;
    justDragged.current = true;
    const first = trail.current[0];
    const dt = e.timeStamp - first.t;
    const vx = dt > 0 ? (e.clientX - first.x) / dt : 0;
    const vy = dt > 0 ? (e.clientY - first.y) / dt : 0;
    const calm = !motion || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // A pause before letting go (or reduced motion) means she just stays where she's dropped.
    if (calm || e.timeStamp - trail.current[trail.current.length - 1].t > 60 || Math.hypot(vx, vy) < MIN_THROW) {
      moveTo(e.clientX, e.clientY);
    } else {
      startGlide(e.clientX, e.clientY, vx, vy);
    }
  };
  const onClick = () => {
    // A drag ends with a click event too: only a real tap (or Enter/Space) says hello.
    if (justDragged.current) {
      justDragged.current = false;
      return;
    }
    greet();
  };
  // Arrow keys nudge her, for anyone not using a mouse or touch.
  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    const step = 0.03;
    const move: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    // Enter/Space here are for Wendy (the button's click), not the game's own Enter key.
    if (e.key === "Enter" || e.key === " ") {
      e.stopPropagation();
      return;
    }
    const m = move[e.key];
    if (!m) return;
    e.preventDefault();
    e.stopPropagation();
    stopGlide();
    setWendySpot({ x: spot.x + m[0], y: spot.y + m[1] });
  };

  // Keep her fully on screen whatever the window size.
  const half = SIZE / 2;
  const left = `clamp(8px, calc(${spot.x * 100}vw - ${half}px), calc(100vw - ${SIZE + 8}px))`;
  const top = `clamp(8px, calc(${spot.y * 100}dvh - ${half}px), calc(100dvh - ${SIZE + 8}px))`;
  // The speech bubble opens to her right, so beside the title it never covers it, unless there's
  // no room there. Once the player has moved her it opens on whichever side has more room.
  const inBrowser = typeof window !== "undefined";
  const center = inBrowser ? wendyCenter(spot, window.innerWidth, window.innerHeight).x : 0;
  const roomRight = inBrowser ? window.innerWidth - center - half - 16 : 240;
  const roomLeft = inBrowser ? center - half - 16 : 0;
  const bubbleLeft = roomRight < roomLeft && (!wendyAtHome() || roomRight < 120);
  const room = bubbleLeft ? roomLeft : roomRight;
  // Beside the end of the title with no room to her right: it opens left, just below the title.
  const drop = bubbleLeft && wendyAtHome() ? (window.innerWidth >= 768 ? 52 : 16) : 0;

  return (
    <div className="fixed left-0 top-0 z-40 will-change-transform" style={{ translate: `${left} ${top}`, width: SIZE, height: SIZE }}>
      {line !== null && (
        <div
          key={line}
          style={{ maxWidth: `min(15rem, 60vw, ${room}px)`, marginTop: drop }}
          className={`wendy-pop pointer-events-none absolute top-1/2 w-max rounded-2xl border border-line bg-surface px-3.5 py-2 font-display text-sm font-bold text-paper shadow-lg ${
            bubbleLeft ? "right-full mr-2" : "left-full ml-2"
          }`}
        >
          {line}
          <span
            aria-hidden="true"
            hidden={drop > 16}
            style={{ marginTop: -drop * 0.6 }}
            className={`absolute top-1/2 h-2.5 w-2.5 -translate-y-1/2 rotate-45 border-line bg-surface ${
              bubbleLeft ? "-right-[6px] border-r border-t" : "-left-[6px] border-b border-l"
            }`}
          />
        </div>
      )}
      <span className="sr-only" role="status" aria-live="polite">
        {line ?? ""}
      </span>
      <button
        type="button"
        aria-label="Wendy, the Endigo spirit. Press to say hello, arrow keys to move her"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => (drag.current = null)}
        onClick={onClick}
        onKeyDown={onKeyDown}
        className="h-full w-full cursor-grab touch-none select-none rounded-full active:cursor-grabbing focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber"
      >
        <span className={`block h-full w-full ${motion ? "wendy-bob" : ""}`}>
          <WendyHead alive={motion} />
        </span>
      </button>
    </div>
  );
});

const OUTLINE = "#0E0B2E";
const ANTLER_LEFT =
  "M35 36 C24 30 15 24 13 14 C12 9 15 5 19 3 C17 8 17 13 19 18 C22 25 31 30 42 33 Z M31 31.5 C32 26 33 23 36 19 C36 24 36 28 36.5 32.5 Z M21 24.5 C22 18 24 13 28 9 C27 15 26 20 26 27 Z";
const ANTLER_RIGHT =
  "M65 36 C76 31 86 25 88 15 C89 10 87 6 84 2 C85 8 84 13 82 18 C78 25 70 30 58 33 Z M68.5 32.5 C67 27 66 24 63 21 C64 25 64 29 64.5 33.5 Z M77 28 C77 20 75 15 72 10 C74 16 74 21 73.5 29 Z M84.5 22 C87 18 90 15.5 94 13.5 C91 17.5 89 20.5 86.5 24.5 Z";

/** Each ear flicks now and then like a deer's, on its own timer so they rarely move together. */
function Ear({ flip = false, alive }: { flip?: boolean; alive: boolean }) {
  return (
    <g transform={flip ? "translate(100 0) scale(-1 1)" : undefined}>
      {/* pivot where the ear meets the skull */}
      <g transform="translate(30 44)">
        <g
          className={alive ? "wendy-ear" : undefined}
          style={{ "--d": flip ? "8.3s" : "6.1s", "--delay": flip ? "-3.7s" : "-0.6s" } as CSSProperties}
        >
          <g transform="translate(-30 -44)">
            <path
              d="M32 38 C24 33.5 13 34 5.5 41.5 Q7.5 43 6.5 45 Q9.5 45.3 9.6 47.6 Q12.8 47 13.8 49.4 Q16.8 48.4 18.6 50.6 Q21 48.9 23.8 50.6 Q26 49 30.5 50 Z"
              fill="#6A62B8"
              stroke={OUTLINE}
              strokeWidth={2.4}
              strokeLinejoin="round"
            />
            <path
              d="M29.5 40.6 C22.5 38.2 15.5 38.8 10.8 42.6 Q12.8 43.4 12.6 45 Q15.4 44.6 16.4 46.6 Q18.6 45.4 20.6 47.2 Q23.4 45.6 27.8 46.8 Z"
              fill="#D6D3EE"
            />
            <path
              d="M14 43.4 L16.6 42.4 M18.4 44.6 L21 43 M22.6 45.4 L25.4 43.8"
              stroke="#B3AEDB"
              strokeWidth={0.9}
              strokeLinecap="round"
              fill="none"
            />
          </g>
        </g>
      </g>
    </g>
  );
}

/** Wendy's face: a cute antlered skull with fluffy deer ears and glowing amber eyes. */
export function WendyHead({ alive = true }: { alive?: boolean }) {
  return (
    <svg viewBox="0 0 100 100" className="h-full w-full drop-shadow-[0_4px_10px_rgba(14,11,46,0.55)]" aria-hidden="true">
      <g fill={OUTLINE} stroke={OUTLINE} strokeWidth={5} strokeLinejoin="round">
        <path d={ANTLER_LEFT} />
        <path d={ANTLER_RIGHT} />
      </g>
      <g fill="#4A4296">
        <path d={ANTLER_LEFT} />
        <path d={ANTLER_RIGHT} />
      </g>
      <g fill="#6A62B8" opacity={0.55}>
        <path d="M33 31.5 C25 28 18 23 15.5 15 C18 22 26 27 38 31 Z" />
        <path d="M67 32 C76 28.5 83 23.5 85.5 16 C83 22.5 75 27.5 62 31 Z" />
      </g>
      <Ear alive={alive} />
      <Ear flip alive={alive} />
      <g stroke={OUTLINE} strokeWidth={2.6} strokeLinejoin="round" strokeLinecap="round">
        <path
          d="M25 51 Q25 28 50 28 Q75 28 75 51 Q75 61 67 66 Q60 70 58.5 77 Q50 83 41.5 77 Q40 70 33 66 Q25 61 25 51 Z"
          fill="#F3F1EA"
        />
        <path
          d="M47.6 70.5 Q46.6 73.5 48 74.3 Q49.2 73.5 48.8 70.5 Z M52.4 70.5 Q53.4 73.5 52 74.3 Q50.8 73.5 51.2 70.5 Z"
          fill={OUTLINE}
          strokeWidth={1.2}
        />
      </g>
      <ellipse cx={31} cy={64} rx={3.4} ry={1.8} fill="#C4A3FF" opacity={0.45} />
      <ellipse cx={69} cy={64} rx={3.4} ry={1.8} fill="#C4A3FF" opacity={0.45} />
      {/* the lightning crack: widest at the skull's edge, zigzagging in toward the middle */}
      <path
        d="M61.9 29.5 L65.7 30.8 L61.1 36.4 L63 37 L51.3 44.6 L58.4 38.3 L56.5 37.9 Z"
        fill={OUTLINE}
        stroke={OUTLINE}
        strokeWidth={0.4}
        strokeLinejoin="round"
      />
      {/* the eyes: sockets and glowing pupils squeeze shut together for a blink now and then */}
      <g className={alive ? "wendy-blink" : undefined}>
        <g stroke={OUTLINE} strokeWidth={2.6}>
          <ellipse cx={38.5} cy={52} rx={8.6} ry={8.2} fill={OUTLINE} />
          <ellipse cx={61.5} cy={52} rx={8.6} ry={8.2} fill={OUTLINE} />
        </g>
        <circle cx={39} cy={53} r={5.6} fill="#FFB224" opacity={0.26} />
        <circle cx={61} cy={53} r={5.6} fill="#FFB224" opacity={0.26} />
        <circle cx={39} cy={53} r={3.5} fill="#FFB224" />
        <circle cx={61} cy={53} r={3.5} fill="#FFB224" />
        <circle cx={40.4} cy={51.5} r={1.3} fill="#FFF3D6" />
        <circle cx={62.4} cy={51.5} r={1.3} fill="#FFF3D6" />
        <circle cx={37.6} cy={54.6} r={0.6} fill="#FFF3D6" />
        <circle cx={59.6} cy={54.6} r={0.6} fill="#FFF3D6" />
      </g>
    </svg>
  );
}
