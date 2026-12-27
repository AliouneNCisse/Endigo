"use client";

import Link from "next/link";
import { hasGuestGames } from "@/lib/waitingGames";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { isUsernameFree, logIn, resendConfirmation, sendPasswordReset, setNewPassword, signUp } from "@/lib/account";
import { MIN_PASSWORD, emailProblem, passwordProblem, usernameProblem } from "@/lib/accountRules";
import { Field, PasswordField, SubmitButton, TextButton } from "./fields";

type EmailProps = { email: string; setEmail: (email: string) => void };

/** Runs one request at a time and holds its error message. */
function useRequest() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (request: () => Promise<string | null>) => {
    if (busy) return false;
    setBusy(true);
    setError(null);
    const problem = await request();
    setBusy(false);
    setError(problem);
    return problem === null;
  };
  return { busy, error, run };
}

function FormError({ error }: { error: string | null }) {
  return error ? (
    <p role="alert" className="text-sm text-[#FF8A8A]">
      {error}
    </p>
  ) : null;
}

const mismatch = (password: string, again: string) => (password === again ? null : "The two passwords don't match");

type LogInProps = EmailProps & {
  onForgot: () => void;
  /**
   * Adds "Don't have an account? Sign up", for the pop-up (the account page has tabs instead).
   * Called when it's clicked, so the pop-up can close: Next.js keeps the page you leave in the
   * background, and it would still be open when you came back.
   */
  onSignUp?: () => void;
};

export function LogInForm({ email, setEmail, onForgot, onSignUp }: LogInProps) {
  const [password, setPassword] = useState("");
  const { busy, error, run } = useRequest();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => emailProblem(email.trim()) ?? (password ? logIn(email.trim(), password) : "Enter your password"));
  };
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <Field label="Email" type="email" value={email} onChange={setEmail} autoComplete="email" />
      <PasswordField label="Password" value={password} onChange={setPassword} autoComplete="current-password" />
      <FormError error={error} />
      <SubmitButton busy={busy}>Log in</SubmitButton>
      {onSignUp && (
        <p className="text-center text-soft">
          Don&apos;t have an account?{" "}
          <Link href="/account?view=signup" onClick={onSignUp} className="font-semibold text-[#7DB1FF] underline underline-offset-2 hover:text-[#A9CBFF]">
            Sign up
          </Link>
        </p>
      )}
      <TextButton onClick={onForgot}>Forgot your password?</TextButton>
    </form>
  );
}

export function SignUpForm({ email, setEmail, onLogIn }: EmailProps & { onLogIn: () => void }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [tried, setTried] = useState(false);
  const [left, setLeft] = useState({ username: false, email: false, password: false });
  /** What the server said about a username: free, taken, or still asking. */
  const [checked, setChecked] = useState<{ name: string; free: boolean | null } | null>(null);
  const [sent, setSent] = useState(false);
  const { busy, error, run } = useRequest();
  const wait = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (wait.current && clearTimeout(wait.current)), []);

  const typeUsername = (name: string) => {
    setUsername(name);
    if (wait.current) clearTimeout(wait.current);
    if (usernameProblem(name)) return;
    // Ask once they pause typing.
    wait.current = setTimeout(async () => {
      const free = await isUsernameFree(name);
      setChecked({ name, free });
    }, 400);
  };
  const answer = checked?.name === username ? checked.free : undefined;
  const nameIssue = usernameProblem(username) ?? (answer === false ? "That username is taken" : null);
  const problems = { username: nameIssue, email: emailProblem(email.trim()), password: passwordProblem(password), again: mismatch(password, again) };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (Object.values(problems).some(Boolean)) return;
    void run(async () => {
      if ((await isUsernameFree(username)) === false) {
        setChecked({ name: username, free: false });
        return "That username is taken";
      }
      return signUp(username, email.trim(), password);
    }).then((ok) => ok && setSent(true));
  };

  if (sent) return <CheckEmail email={email.trim()} onLogIn={onLogIn} />;
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <Field
        label="Username"
        value={username}
        onChange={typeUsername}
        onBlur={() => setLeft((l) => ({ ...l, username: true }))}
        autoComplete="username"
        maxLength={16}
        problem={tried || (left.username && username) || answer === false ? problems.username : null}
        hint={answer ? <span className="text-[#6EE7B7]">{username} is free</span> : "3 to 16 letters, numbers or _"}
      />
      <Field
        label="Email"
        type="email"
        value={email}
        onChange={setEmail}
        onBlur={() => setLeft((l) => ({ ...l, email: true }))}
        autoComplete="email"
        problem={tried || (left.email && email) ? problems.email : null}
        hint="We'll send a link to confirm it's yours"
      />
      <PasswordField
        label="Password"
        value={password}
        onChange={setPassword}
        onBlur={() => setLeft((l) => ({ ...l, password: true }))}
        autoComplete="new-password"
        problem={tried || (left.password && password) ? problems.password : null}
        hint={`At least ${MIN_PASSWORD} characters`}
      />
      <PasswordField
        label="Type the password again"
        value={again}
        onChange={setAgain}
        autoComplete="new-password"
        // Speak up as soon as what they've typed can't become a match.
        problem={tried || (again && !password.startsWith(again)) ? problems.again : null}
        hint={again && password === again ? <span className="text-[#6EE7B7]">The passwords match</span> : null}
      />
      <FormError error={error} />
      <SubmitButton busy={busy}>Create account</SubmitButton>
    </form>
  );
}

function CheckEmail({ email, onLogIn }: { email: string; onLogIn: () => void }) {
  const [again, setAgain] = useState(false);
  const { busy, error, run } = useRequest();
  const [waiting] = useState(hasGuestGames);
  return (
    <div className="flex flex-col gap-4" role="status">
      <p className="text-lg">
        Check <b className="break-words">{email}</b> and open the link to finish.
      </p>
      {waiting && <p className="text-sm text-soft">The games you just played are saved for you. They&apos;ll join your stats when you log in on this device.</p>}
      <p className="text-sm text-soft">
        Nothing there? Look in your spam folder, or send it again.
      </p>
      <FormError error={error} />
      <TextButton onClick={() => void run(() => resendConfirmation(email)).then((ok) => ok && setAgain(true))}>
        {busy ? "Sending…" : again ? "Sent again" : "Send the link again"}
      </TextButton>
      <TextButton onClick={onLogIn}>Go to log in</TextButton>
    </div>
  );
}

export function ForgotForm({ email, setEmail, onBack }: EmailProps & { onBack: () => void }) {
  const [sent, setSent] = useState(false);
  const { busy, error, run } = useRequest();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => emailProblem(email.trim()) ?? sendPasswordReset(email.trim())).then((ok) => ok && setSent(true));
  };
  if (sent) {
    return (
      <div className="flex flex-col gap-4" role="status">
        {/* Says "if", so nobody can use this to find out who has an account. */}
        <p className="text-lg">
          If <b className="break-words">{email.trim()}</b> has an account, a reset link is on its way.
        </p>
        <p className="text-sm text-soft">Open it on this device to choose a new password. Check your spam folder too.</p>
        <TextButton onClick={onBack}>Back to log in</TextButton>
      </div>
    );
  }
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <p className="text-soft">Enter your email and we&apos;ll send you a link to choose a new one.</p>
      <Field label="Email" type="email" value={email} onChange={setEmail} autoComplete="email" />
      <FormError error={error} />
      <SubmitButton busy={busy}>Send reset link</SubmitButton>
      <TextButton onClick={onBack}>Back to log in</TextButton>
    </form>
  );
}

export function NewPasswordForm() {
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [tried, setTried] = useState(false);
  const { busy, error, run } = useRequest();
  const problem = passwordProblem(password);
  const different = mismatch(password, again);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (!problem && !different) void run(() => setNewPassword(password));
  };
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <PasswordField
        label="New password"
        value={password}
        onChange={setPassword}
        autoComplete="new-password"
        problem={tried ? problem : null}
        hint={`At least ${MIN_PASSWORD} characters`}
      />
      <PasswordField
        label="Type it again"
        value={again}
        onChange={setAgain}
        autoComplete="new-password"
        problem={tried || (again && !password.startsWith(again)) ? different : null}
      />
      <FormError error={error} />
      <SubmitButton busy={busy}>Save new password</SubmitButton>
    </form>
  );
}
