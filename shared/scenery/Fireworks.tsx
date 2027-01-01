"use client";

import { useEffect, useRef } from "react";
import type { BackgroundId } from "@/lib/backgrounds";
import { between, DESKTOP, PHONE, type Size } from "../sky";
import { useMedia } from "../useMedia";
import { LIGHT_DEVICE } from "../useSteppedScenery";
import { whenVisible } from "../whenVisible";
import { MOUNTAINS, STORYBOOK_HILLS } from "../Winter";
import { colorAt, GAPS, glowAt, planFirework, sparkAt, viewOf, type Firework, type Mood } from "./sparks";

/** How long after midnight on January 1 opening the game still gets the big welcome. */
const WELCOME_MS = 60_000;
/** Phones draw them 30 times a second, like a film, to leave time for typing. */
const LIGHT_FRAME_MS = 1000 / 30;

/**
 * New Year fireworks, drawn on a canvas between the sky and the scenery: the forest's trees stand in
 * front of them, and the hills and mountains (which are part of the picture) are cut out of them.
 * It only draws while one is in the air. See sparks.ts for how they move.
 */
export function Fireworks({ id, wide, mood }: { id: BackgroundId; wide: boolean; mood: Mood }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const light = useMedia(LIGHT_DEVICE);
  const moodRef = useRef(mood);
  const show = useRef<{ volley: () => void; hurry: () => void } | null>(null);

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx) return;
    const size = wide ? DESKTOP : PHONE;
    const ground = groundOf(id, wide, size);
    const detail = light ? 0.6 : 1;
    let view = viewOf(size, window.innerWidth, window.innerHeight);
    let flying: { f: Firework; start: number }[] = [];
    let frame = 0;
    let drawnAt = 0;
    let timer = 0;
    let stopWaiting = () => {};
    const volleys = new Set<number>();

    const fit = () => {
      view = viewOf(size, window.innerWidth, window.innerHeight);
      const sharp = Math.min(window.devicePixelRatio || 1, light ? 1.5 : 2);
      el.width = Math.round(window.innerWidth * sharp);
      el.height = Math.round(window.innerHeight * sharp);
      const k = view.scale * sharp;
      ctx.setTransform(k, 0, 0, k, -view.left * k, -view.top * k);
      ctx.lineCap = "round";
    };

    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      if (light && now - drawnAt < LIGHT_FRAME_MS - 4) return;
      drawnAt = now;
      ctx.clearRect(0, 0, size.w, size.h);
      flying = flying.filter(({ f, start }) => (now - start) / 1000 < f.seconds);
      if (flying.length === 0) {
        cancelAnimationFrame(frame);
        frame = 0;
        return;
      }
      ctx.globalCompositeOperation = "lighter";
      for (const { f, start } of flying) drawFirework(ctx, f, Math.max(0, now - start) / 1000, id === "tapestry");
      if (ground) {
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = "destination-out";
        ctx.fill(ground);
      }
      ctx.globalCompositeOperation = "source-over";
    };

    const launch = (calm: boolean) => {
      flying.push({ f: planFirework(id, size, view, calm, detail, Math.random), start: performance.now() });
      if (!frame) frame = requestAnimationFrame(draw);
    };
    const next = (first?: number) => {
      const [a, b] = GAPS[moodRef.current === "calm" ? "calm" : "full"];
      timer = window.setTimeout(
        () => {
          // Nothing sets off while nobody is looking.
          stopWaiting = whenVisible(() => {
            launch(moodRef.current === "calm");
            next();
          });
        },
        (first ?? between(a, b) * (light ? 1.4 : 1)) * 1000
      );
    };
    /** A quick run of them, for midnight and the end of a round. */
    const volley = () => {
      for (let i = 0; i < (light ? 8 : 14); i++) {
        const t = window.setTimeout(() => {
          volleys.delete(t);
          if (!document.hidden) launch(false);
        }, i * 300 + Math.random() * 200);
        volleys.add(t);
      }
    };
    /** Starts the wait again, now that they go off more or less often. */
    const hurry = () => {
      clearTimeout(timer);
      stopWaiting();
      next();
    };

    fit();
    window.addEventListener("resize", fit);
    show.current = { volley, hurry };
    const today = new Date();
    if (moodRef.current !== "calm" && today.getTime() - new Date(today.getFullYear(), 0, 1).getTime() < WELCOME_MS) volley();
    next(0.4);
    return () => {
      show.current = null;
      window.removeEventListener("resize", fit);
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      stopWaiting();
      volleys.forEach(clearTimeout);
    };
  }, [id, wide, light]);

  useEffect(() => {
    if (moodRef.current === mood) return;
    moodRef.current = mood;
    show.current?.hurry();
    if (mood === "finale") show.current?.volley();
  }, [mood]);

  return <canvas ref={canvas} data-fireworks={mood} className="absolute inset-0 h-full w-full" />;
}

/** Draws one firework as it looks `t` seconds after setting off. On the tapestry it's stitched. */
function drawFirework(ctx: CanvasRenderingContext2D, f: Firework, t: number, stitched: boolean) {
  const age = t - f.rise;
  if (age < 0) {
    // The rocket slows down as it climbs, and its tail shortens until it's gone.
    const climb = (s: number) => 1 - (1 - Math.max(0, s) / f.rise) ** 2;
    const [now, tail] = [climb(t), climb(t - 0.14)];
    const at = (p: number) => [f.from.x + (f.at.x - f.from.x) * p, f.from.y + (f.at.y - f.from.y) * p] as const;
    ctx.globalAlpha = 0.75 * (1 - 0.6 * now);
    ctx.strokeStyle = "rgb(255 215 150)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(...at(tail));
    ctx.lineTo(...at(now));
    ctx.stroke();
    return;
  }
  if (stitched) ctx.setLineDash([3.6, 1.8]);
  for (const g of f.groups) {
    const progress = age / g.life;
    if (progress >= 1) continue;
    const glow = glowAt(progress);
    ctx.strokeStyle = `rgb(${colorAt(g.colors, progress).join(" ")})`;
    // The tail in three pieces, each fainter and thinner than the one ahead of it
    for (let piece = 0; piece < 3; piece++) {
      const from = Math.max(0, age - (g.tail * (piece + 1)) / 3);
      const to = Math.max(0, age - (g.tail * piece) / 3);
      if (to <= 0) break;
      ctx.globalAlpha = glow * [1, 0.5, 0.2][piece];
      ctx.lineWidth = g.width * (1 - 0.35 * progress) * (1 - piece * 0.2);
      ctx.beginPath();
      for (let i = 0; i < g.speeds.length; i += 2) {
        const [x0, y0] = sparkAt(g.speeds[i], g.speeds[i + 1], g, from);
        const [x1, y1] = sparkAt(g.speeds[i], g.speeds[i + 1], g, to);
        ctx.moveTo(f.at.x + x0, f.at.y + y0);
        ctx.lineTo(f.at.x + x1, f.at.y + y1);
      }
      ctx.stroke();
    }
    if (g.crackle && progress > 0.5) drawPops(ctx, f, g, age, progress);
  }
  ctx.setLineDash([]);
}

/** Little white pops where a crackler's sparks are going out, a few at a time. */
function drawPops(ctx: CanvasRenderingContext2D, f: Firework, g: Firework["groups"][number], age: number, progress: number) {
  const beat = Math.floor(age * 14);
  const r = f.radius * 0.035 + 1;
  ctx.globalAlpha = 0.9 * (1 - progress) ** 0.5;
  ctx.strokeStyle = "rgb(255 248 225)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i < g.speeds.length; i += 2) {
    if ((i * 7 + beat * 5) % 11 > 2) continue;
    const [x, y] = sparkAt(g.speeds[i], g.speeds[i + 1], g, age);
    const [cx, cy] = [f.at.x + x, f.at.y + y];
    ctx.moveTo(cx - r, cy);
    ctx.lineTo(cx + r, cy);
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx, cy + r);
  }
  ctx.stroke();
}

const CASTLE =
  "M52 548h12v40h-12Z M50 548L58 532L66 548Z M66 560h22v28h-22Z M88 552h10v36h-10Z M86 552L93 538L100 552Z M80 550h5v11h-5Z";

/** The land that's part of the map's picture, if any: fireworks go off behind it. */
function groundOf(id: BackgroundId, wide: boolean, size: Size): Path2D | null {
  const ground = new Path2D();
  if (id === "storybook") {
    const { top, shiftDesktop } = STORYBOOK_HILLS.back;
    const hill = new Path2D(`${top} L390 844 L0 844 Z`);
    ground.addPath(hill, wide ? new DOMMatrix().translate(0, shiftDesktop).scale(3.6923, 1) : undefined);
    ground.addPath(new Path2D(CASTLE), wide ? new DOMMatrix().translate(60, -170).scale(1.4) : undefined);
    return ground;
  }
  if (id === "aurora") {
    MOUNTAINS[wide ? "desktop" : "phone"].forEach(([x, y], i) => (i ? ground.lineTo(x, y) : ground.moveTo(x, y)));
    ground.lineTo(size.w, size.h);
    ground.lineTo(0, size.h);
    return ground;
  }
  return null;
}
