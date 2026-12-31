"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { musicFor, musicProgress, playTrack, TRACKS, type TrackId } from "@/lib/music";
import { setSetting, type KeyboardMode, type Settings } from "@/lib/settings";
import { useSettings } from "./useSettings";

/**
 * The sound (mute) and settings buttons on the right of the header.
 * Settings opens as a square panel in the middle of the screen. It doesn't pause the clock.
 */
export function SettingsButtons() {
  const settings = useSettings();
  const [open, setOpen] = useState(false);
  const gear = useRef<HTMLButtonElement>(null);
  return (
    <div className="flex items-center gap-1">
      <IconButton
        label={settings.sound ? "Mute sound" : "Turn sound on"}
        pressed={settings.sound}
        onClick={() => setSetting("sound", !settings.sound)}
      >
        {settings.sound ? <SpeakerOn /> : <SpeakerOff />}
      </IconButton>
      <IconButton label="Settings" onClick={() => setOpen(true)} buttonRef={gear}>
        <Gear />
      </IconButton>
      {open && (
        <SettingsDialog
          settings={settings}
          onClose={() => {
            setOpen(false);
            gear.current?.focus();
          }}
        />
      )}
    </div>
  );
}

function SettingsDialog({ settings, onClose }: { settings: Settings; onClose: () => void }) {
  const titleId = useId();
  const closeButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    // While it's open the game ignores typing, and Escape closes it.
    document.documentElement.dataset.dialog = "open";
    closeButton.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      delete document.documentElement.dataset.dialog;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-ink/70 p-4 backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="flex aspect-square max-h-[92vh] w-[min(92vw,27rem)] flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-line px-5 py-3">
          <h2 id={titleId} className="font-display text-xl font-bold tracking-[0.04em]">
            Settings
          </h2>
          <IconButton label="Close settings" onClick={onClose} buttonRef={closeButton}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </IconButton>
        </div>

        <div className="flex-1 overflow-y-auto px-5 pb-5">
          <Section title="Gameplay">
            <Toggle
              label="Autocorrect"
              hint="Suggest the word you probably meant"
              checked={settings.autocorrect}
              onChange={(v) => setSetting("autocorrect", v)}
            />
            <Toggle
              label="Clear wrong words"
              hint="Empty the box when a word isn't accepted and there's nothing to suggest"
              checked={settings.clearWrong}
              onChange={(v) => setSetting("clearWrong", v)}
            />
            <Toggle
              label="Longer reading time"
              hint="10 seconds to read the category instead of 5"
              checked={settings.longReveal}
              onChange={(v) => setSetting("longReveal", v)}
            />
            <Choice
              label="On-screen keyboard"
              value={settings.keyboard}
              options={[
                ["auto", "Auto"],
                ["always", "Always"],
                ["never", "Never"],
              ]}
              onChange={(v) => setSetting("keyboard", v)}
            />
          </Section>

          <Section title="Audio">
            <Toggle
              label="Sound"
              hint="Everything, like the speaker button"
              checked={settings.sound}
              onChange={(v) => setSetting("sound", v)}
            />
            <Toggle
              label="Clock ticking"
              hint="In the last 5 seconds"
              checked={settings.tick}
              disabled={!settings.sound}
              onChange={(v) => setSetting("tick", v)}
            />
            <Toggle
              label="Vibration"
              hint="On phones, when a word isn't accepted"
              checked={settings.vibration}
              onChange={(v) => setSetting("vibration", v)}
            />
            <Toggle label="Music" checked={settings.music} disabled={!settings.sound} onChange={(v) => setSetting("music", v)} />
            <Slider
              label="Music volume"
              value={settings.musicVolume}
              disabled={!settings.sound || !settings.music}
              onChange={(v) => setSetting("musicVolume", v)}
            />
            <TrackList settings={settings} />
          </Section>

          <Section title="Display">
            <Toggle
              label="Moving background"
              hint="Stars, trees, animals and other scenery motion"
              checked={settings.motion}
              onChange={(v) => setSetting("motion", v)}
            />
          </Section>

          <p className="mt-4 text-xs text-muted">
            Settings are saved on this device. Opening them doesn&apos;t pause the clock.
          </p>
        </div>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-4">
      <h3 className="mb-1 text-xs font-bold uppercase tracking-[0.08em] text-muted">{title}</h3>
      <div className="divide-y divide-line">{children}</div>
    </section>
  );
}

/** An on/off switch: slides right and turns green when on. */
function Toggle({
  label,
  hint,
  checked,
  disabled = false,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (value: boolean) => void;
}) {
  const id = useId();
  return (
    <div className={`flex items-center justify-between gap-4 py-2 ${disabled ? "opacity-50" : ""}`}>
      <div>
        <div id={`${id}-label`} className="text-sm font-semibold text-paper">
          {label}
        </div>
        {hint && (
          <div id={`${id}-hint`} className="text-xs text-muted">
            {hint}
          </div>
        )}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={`${id}-label`}
        aria-describedby={hint ? `${id}-hint` : undefined}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className="flex h-11 w-14 shrink-0 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-amber"
      >
        <span className={`relative h-7 w-12 rounded-full transition-colors ${checked ? "bg-[#2FB457]" : "bg-line"}`}>
          <span
            className={`absolute top-0.5 left-0.5 h-6 w-6 rounded-full bg-paper shadow transition-transform ${
              checked ? "translate-x-5" : "translate-x-0"
            }`}
          />
        </span>
      </button>
    </div>
  );
}

const TRACK_IDS = Object.keys(TRACKS) as TrackId[];

/** Bars for each track's row, from how loud it is along the way. */
const WAVES: Record<TrackId, number[]> = {
  campfire: [41, 87, 72, 74, 36, 66, 72, 66, 47, 38, 73, 62, 45, 40, 66, 65, 61, 51, 50, 65, 100, 45, 53, 85, 82, 58, 51, 54, 64, 69, 38, 35, 44, 64, 78, 62],
  starlight: [50, 72, 81, 89, 48, 50, 63, 81, 65, 42, 64, 67, 71, 55, 45, 65, 79, 58, 39, 67, 77, 80, 45, 57, 99, 72, 54, 66, 100, 68, 68, 62, 45, 51, 64, 67],
  lullaby: [66, 63, 54, 77, 74, 53, 78, 100, 69, 80, 72, 53, 62, 57, 38, 83, 81, 56, 65, 70, 76, 73, 50, 37, 78, 78, 58, 53, 33, 77, 67, 87, 64, 82, 46, 33],
  forest: [47, 68, 80, 67, 49, 95, 85, 96, 80, 86, 100, 52, 68, 87, 75, 55, 67, 64, 69, 87, 74, 74, 88, 69, 74, 53, 44, 70, 60, 73, 45, 58, 80, 75, 58, 55],
  hearth: [74, 69, 60, 64, 59, 55, 79, 60, 55, 61, 57, 66, 54, 78, 70, 61, 45, 38, 62, 73, 59, 82, 66, 58, 68, 61, 55, 78, 64, 91, 55, 100, 64, 57, 38, 32],
  mist: [36, 67, 62, 56, 72, 100, 78, 77, 41, 67, 86, 91, 80, 54, 55, 75, 75, 73, 45, 61, 58, 71, 72, 84, 81, 69, 45, 71, 75, 67, 66, 56, 70, 65, 66, 48],
};

/** Every track, to listen to and switch between. The one you play stays on as the game's music. */
function TrackList({ settings }: { settings: Settings }) {
  const on = musicFor(settings)?.track ?? null;
  const [progress, setProgress] = useState(0);
  useEffect(() => {
    if (!on) return;
    const id = setInterval(() => {
      const now = musicProgress();
      setProgress(now?.track === on ? now.at : 0);
    }, 250);
    return () => clearInterval(id);
  }, [on]);
  return (["Night", "Folklore"] as const).map((group) => (
    <div key={group} role="group" aria-label={`${group} music`} className="pt-3 pb-1">
      <div className="text-sm font-semibold text-paper">{group}</div>
      {TRACK_IDS.filter((t) => TRACKS[t].group === group).map((t) => {
        const playing = on === t;
        return (
          <button
            key={t}
            type="button"
            aria-label={`${playing ? "Pause" : "Play"} ${TRACKS[t].name}`}
            onClick={() => (playing ? setSetting("music", false) : playTrack(t))}
            className="flex w-full items-center gap-3 rounded-xl px-1 py-2 text-left hover:bg-key focus-visible:outline-2 focus-visible:outline-amber"
          >
            <span className={`flex size-11 shrink-0 items-center justify-center rounded-full ${playing ? "bg-amber text-ink" : "bg-key text-paper"}`}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d={playing ? "M6 4h4v16H6zM14 4h4v16h-4z" : "M7 4v16l13-8z"} />
              </svg>
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-paper">{TRACKS[t].name}</span>
              <span className="block text-xs text-muted">{TRACKS[t].about}</span>
            </span>
            <span className="flex h-7 w-24 shrink-0 items-center gap-px" aria-hidden="true">
              {WAVES[t].map((h, i) => (
                <span
                  key={i}
                  style={{ height: `${h}%` }}
                  className={`flex-1 rounded-full ${playing && progress * WAVES[t].length > i ? "bg-amber" : "bg-[#6D62BD]"}`}
                />
              ))}
            </span>
          </button>
        );
      })}
    </div>
  ));
}

/** A 0 to 100 slider. */
function Slider({ label, value, disabled, onChange }: { label: string; value: number; disabled: boolean; onChange: (value: number) => void }) {
  const id = useId();
  return (
    <div className={`flex items-center justify-between gap-4 py-2 ${disabled ? "opacity-50" : ""}`}>
      <label htmlFor={id} className="shrink-0 text-sm font-semibold text-paper">
        {label}
      </label>
      <div className="flex min-w-0 items-center gap-3">
        <input
          id={id}
          type="range"
          min={0}
          max={100}
          step={5}
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(Number(e.target.value))}
          className="h-11 w-36 min-w-0 accent-amber focus-visible:outline-2 focus-visible:outline-amber"
        />
        <span className="w-10 text-right text-sm text-soft tabular-nums">{value}%</span>
      </div>
    </div>
  );
}

/** A choice between a few options (for settings that aren't simply on or off). */
function Choice({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: KeyboardMode;
  options: [KeyboardMode, string][];
  onChange: (value: KeyboardMode) => void;
}) {
  const id = useId();
  return (
    <div className="flex items-center justify-between gap-4 py-2">
      <div id={id} className="text-sm font-semibold text-paper">
        {label}
      </div>
      <div role="radiogroup" aria-labelledby={id} className="flex rounded-full bg-line p-0.5">
        {options.map(([v, text]) => (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={value === v}
            onClick={() => onChange(v)}
            className={`min-h-9 rounded-full px-3 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-amber ${
              value === v ? "bg-[#2FB457] text-white" : "text-soft"
            }`}
          >
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}

function IconButton({
  label,
  pressed,
  onClick,
  buttonRef,
  children,
}: {
  label: string;
  pressed?: boolean;
  onClick: () => void;
  buttonRef?: React.Ref<HTMLButtonElement>;
  children: ReactNode;
}) {
  return (
    <button
      ref={buttonRef}
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      onClick={onClick}
      className="flex h-11 w-11 items-center justify-center rounded-xl text-paper transition-colors hover:bg-key focus-visible:outline-2 focus-visible:outline-amber"
    >
      {children}
    </button>
  );
}

const ICON = { width: 22, height: 22, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };

function SpeakerOn() {
  return (
    <svg {...ICON}>
      <path d="M11 5L6 9H3v6h3l5 4V5z" />
      <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" />
    </svg>
  );
}

function SpeakerOff() {
  return (
    <svg {...ICON}>
      <path d="M11 5L6 9H3v6h3l5 4V5z" />
      <path d="M22 9l-6 6M16 9l6 6" />
    </svg>
  );
}

function Gear() {
  return (
    <svg {...ICON}>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </svg>
  );
}
