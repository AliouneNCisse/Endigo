"use client";

import { useState, type FormEvent } from "react";
import { deleteAccount } from "@/lib/account";
import { PasswordField, TextButton } from "./fields";

/** At the bottom of the account page. Opens up first, so one stray tap can't delete anything. */
export function DeleteAccount() {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!password) return setProblem("Type your password");
    setBusy(true);
    setProblem(null);
    // When it works, this whole page is replaced by the log-in form.
    void deleteAccount(password).then((p) => {
      setProblem(p);
      setBusy(false);
    });
  };
  const close = () => {
    setOpen(false);
    setPassword("");
    setProblem(null);
  };

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="min-h-11 self-center text-sm text-muted underline-offset-4 hover:text-paper hover:underline">
        Delete my account
      </button>
    );
  }
  return (
    <section className="rounded-3xl border border-[#C62F3B] bg-surface p-5 md:p-6">
      <h2 className="font-display text-xl font-bold">Delete your account?</h2>
      <p className="mt-1 text-soft">
        This deletes your email, username, scores and stats right away. It can&apos;t be undone.
      </p>
      <form onSubmit={submit} noValidate className="mt-4 flex max-w-md flex-col gap-3">
        <PasswordField label="Your password" value={password} onChange={setPassword} autoComplete="current-password" problem={problem} />
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <button
            type="submit"
            disabled={busy}
            className="h-11 rounded-xl bg-[#C62F3B] px-6 font-bold text-white hover:bg-[#D93C49] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-paper disabled:opacity-60"
          >
            {busy ? "Deleting…" : "Delete forever"}
          </button>
          <TextButton onClick={close}>Keep my account</TextButton>
        </div>
      </form>
    </section>
  );
}
