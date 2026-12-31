"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState, useSyncExternalStore, type ReactNode } from "react";
import { Background } from "@/shared/Background";
import { SettingsButtons } from "@/shared/SettingsMenu";
import { useAccount } from "@/shared/useAccount";
import { DAILY_BACKGROUND } from "@/lib/backgrounds";
import { SUPPORT_EMAIL } from "@/lib/contact";
import { holidayFor } from "@/lib/season";
import { keepUsername } from "@/lib/account";
import { FORGOT_TITLES, ForgotForm, LogInForm, NewPasswordForm, SignUpForm, UsernameForm, type Forgot } from "./forms";
import { TextButton } from "./fields";
import { Profile } from "./Profile";

const noop = () => () => {};
const holidayNow = () => holidayFor(new Date());

export default function AccountPage() {
  const account = useAccount();
  const holiday = useSyncExternalStore(noop, holidayNow, () => false);
  return (
    <>
      <Background id={DAILY_BACKGROUND} holiday={holiday} />
      <header className="border-b border-line">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 md:px-8">
          <Link href="/" className="font-display text-xl font-bold tracking-[0.06em] md:text-2xl">
            ENDIGO <span className="font-medium text-muted">Account</span>
          </Link>
          <div className="flex items-center gap-2">
            <Link href="/" className="flex h-11 items-center rounded-xl border border-line px-4 text-sm font-bold hover:border-amber">
              Play
            </Link>
            <SettingsButtons />
          </div>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col px-5 py-8 md:py-12">
        {account.status === "off" ? (
          <Card title="Accounts are coming soon">
            <p className="text-soft">You can keep playing without one.</p>
          </Card>
        ) : account.status === "loading" ? (
          <p className="mt-10 text-center text-muted" role="status">
            Loading…
          </p>
        ) : account.status === "in" && account.recovering ? (
          <Card title="Choose a new password">
            <NewPasswordForm />
          </Card>
        ) : account.status === "in" && account.renaming ? (
          <Card title="Your username">
            {account.username && (
              <p className="text-lg">
                It&apos;s <b className="break-words text-amber">{account.username}</b>. Keep it, or pick a new one.
              </p>
            )}
            <UsernameForm current={account.username} />
            <TextButton onClick={keepUsername}>{account.username ? `Keep ${account.username}` : "Go to my account"}</TextButton>
          </Card>
        ) : account.status === "in" ? (
          <Profile username={account.username} email={account.email} />
        ) : (
          <LoggedOut linkProblem={account.linkProblem} deleted={account.deleted} />
        )}
        <p className="mt-auto pt-10 text-center text-sm text-muted">
          <Link href="/privacy" className="underline-offset-4 hover:text-paper hover:underline">
            Privacy policy
          </Link>
          {" · "}
          <a href={`mailto:${SUPPORT_EMAIL}`} className="underline-offset-4 hover:text-paper hover:underline">
            {SUPPORT_EMAIL}
          </a>
        </p>
      </main>
    </>
  );
}

function LoggedOut({ linkProblem, deleted }: { linkProblem: boolean; deleted: boolean }) {
  // /account?view=signup opens on the sign-up form.
  const asked = useSearchParams().get("view");
  const [view, setView] = useState<"login" | "signup" | Forgot>(asked === "signup" ? "signup" : "login");
  const [email, setEmail] = useState("");
  const shared = { email, setEmail };
  const titles = { login: "Log in", signup: "Create your account", ...FORGOT_TITLES };
  return (
    <Card title={titles[view]}>
      {linkProblem && (
        <p role="alert" className="rounded-xl border border-[#FF8A8A]/60 px-4 py-3 text-sm text-[#FFB3B3]">
          That email link is too old or was already used. Log in, or ask for a new one.
        </p>
      )}
      {deleted && (
        <p role="status" className="rounded-xl border border-line px-4 py-3 text-sm text-soft">
          Your account and everything saved with it have been deleted.
        </p>
      )}
      {(view === "login" || view === "signup") && (
        <div className="grid grid-cols-2 gap-1 rounded-xl border border-line p-1" role="group" aria-label="Log in or sign up">
          {(["login", "signup"] as const).map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={view === v}
              onClick={() => setView(v)}
              className={`h-10 rounded-lg text-sm font-bold ${view === v ? "bg-key text-paper" : "text-muted hover:text-paper"}`}
            >
              {v === "login" ? "Log in" : "Sign up"}
            </button>
          ))}
        </div>
      )}
      {view === "login" && <LogInForm {...shared} onForgot={setView} />}
      {view === "signup" && <SignUpForm {...shared} onLogIn={() => setView("login")} />}
      {(view === "password" || view === "username") && <ForgotForm key={view} what={view} {...shared} onBack={() => setView("login")} />}
    </Card>
  );
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mx-auto flex w-full max-w-md flex-col gap-5 rounded-3xl border border-line bg-surface p-6 md:p-8">
      <h1 className="font-display text-3xl font-bold">{title}</h1>
      {children}
    </section>
  );
}
