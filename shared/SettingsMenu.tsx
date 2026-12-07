"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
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

          <Section title="Sound">
            <Toggle label="Sound effects" checked={settings.sound} onChange={(v) => setSetting("sound", v)} />
            <Toggle
              label="Clock ticking"
              hint="In the last 10 seconds"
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
