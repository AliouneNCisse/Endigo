"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";

/** How long a password stays readable after tapping the eye. */
export const PEEK_MS = 3000;

type FieldProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** Shown in red under the box. */
  problem?: string | null;
  /** Shown under the box when there's no problem. */
  hint?: ReactNode;
  type?: "text" | "email" | "password";
  autoComplete: string;
  maxLength?: number;
  onBlur?: () => void;
  after?: ReactNode;
};

export function Field({ label, value, onChange, problem, hint, type = "text", autoComplete, maxLength, onBlur, after }: FieldProps) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5 text-left">
      <label htmlFor={id} className="text-sm font-semibold text-soft">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type={type}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onBlur}
          autoComplete={autoComplete}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          maxLength={maxLength}
          aria-invalid={Boolean(problem)}
          aria-describedby={`${id}-note`}
          className={`h-12 w-full rounded-xl border bg-ink/50 px-3.5 text-base text-paper outline-none focus:border-amber ${after ? "pr-13" : ""} ${problem ? "border-[#FF8A8A]" : "border-line"}`}
        />
        {after}
      </div>
      <p id={`${id}-note`} role={problem ? "alert" : undefined} className={`text-sm ${problem ? "text-[#FF8A8A]" : "text-muted"} empty:hidden`}>
        {problem ?? hint}
      </p>
    </div>
  );
}

/** A password box with an eye button that shows what you typed for 3 seconds, then hides it again. */
export function PasswordField(props: Omit<FieldProps, "type" | "after">) {
  const [shown, setShown] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stop = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  useEffect(() => stop, []);
  const peek = () => {
    stop();
    setShown(!shown);
    if (!shown) timer.current = setTimeout(() => setShown(false), PEEK_MS);
  };
  return (
    <Field
      {...props}
      type={shown ? "text" : "password"}
      after={
        <button
          type="button"
          onClick={peek}
          aria-label={shown ? "Hide password" : "Show password for 3 seconds"}
          title={shown ? "Hide" : "Show for 3 seconds"}
          className="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-xl text-muted hover:text-paper focus-visible:outline-2 focus-visible:outline-amber"
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12Z" />
            <circle cx="12" cy="12" r="2.8" />
            {!shown && <path d="M4 20 20 4" />}
          </svg>
        </button>
      }
    />
  );
}

export function SubmitButton({ busy, children }: { busy: boolean; children: ReactNode }) {
  return (
    <button type="submit" disabled={busy} className="h-13 rounded-2xl bg-amber text-lg font-bold text-ink hover:brightness-105 disabled:opacity-60">
      {busy ? "One moment…" : children}
    </button>
  );
}

export function TextButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="min-h-11 text-sm font-semibold text-amber underline-offset-4 hover:underline">
      {children}
    </button>
  );
}
