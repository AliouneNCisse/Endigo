/**
 * Player accounts, kept by Supabase (see supabase/README.md for the setup).
 *
 * Supabase stores the email and a scrambled (hashed) password; this app never sees or keeps
 * passwords. Being logged in is remembered in this browser, so opening the game again on the
 * same device keeps you logged in until you log out.
 *
 * Without the two NEXT_PUBLIC_SUPABASE_... settings, accounts are simply switched off and the
 * game works as before.
 */
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { SUPPORT_EMAIL } from "./contact";
import { forgetPlayerName, setPlayerName } from "./player";
import { forgetGames, holdGuestGames } from "./waitingGames";

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

export type Account = {
  /** "off": accounts aren't set up. "loading": still checking whether this device is logged in. */
  status: "off" | "loading" | "out" | "in";
  userId: string | null;
  email: string | null;
  username: string | null;
  /** Came from a password reset email: ask for the new password. */
  recovering: boolean;
  /** Came from a "Forgot your username?" email: show the username and offer a new one. */
  renaming: boolean;
  /** The email link that was opened didn't work (too old, or already used). */
  linkProblem: boolean;
  /** Their account was deleted a moment ago. */
  deleted: boolean;
};

const LOGGED_OUT: Account = { status: "out", userId: null, email: null, username: null, recovering: false, renaming: false, linkProblem: false, deleted: false };
const OFF: Account = { ...LOGGED_OUT, status: "off" };
export const LOADING: Account = { ...LOGGED_OUT, status: "loading" };

let account: Account = URL_ && KEY ? LOADING : OFF;
let clientPromise: Promise<SupabaseClient> | null = null;
const listeners = new Set<() => void>();

function update(next: Account) {
  account = next;
  listeners.forEach((l) => l());
}

export const getAccount = () => account;
/** What the server renders: it can't know who's logged in. */
export const getServerAccount = () => (URL_ && KEY ? LOADING : OFF);

export function subscribeAccount(onChange: () => void): () => void {
  listeners.add(onChange);
  if (account.status !== "off") void client();
  return () => listeners.delete(onChange);
}

/** The Supabase connection, loaded the first time it's needed. */
export function client(): Promise<SupabaseClient> {
  if (!URL_ || !KEY) return Promise.reject(new Error("Accounts aren't set up"));
  clientPromise ??= (async () => {
    // Read before Supabase tidies the address bar.
    const link = new URLSearchParams(window.location.hash.slice(1));
    const linkProblem = link.has("error_code");
    // Only sendUsernameLink sends this kind of link. Used up by the first login after it.
    let renamingLink = link.get("type") === "magiclink";
    const { createClient } = await import("@supabase/supabase-js");
    const supabase = createClient(URL_, KEY);
    supabase.auth.onAuthStateChange((event, session) => {
      if (!session) return update({ ...LOGGED_OUT, linkProblem: linkProblem && event === "INITIAL_SESSION" });
      const recovering = event === "PASSWORD_RECOVERY" || (account.recovering && event !== "SIGNED_OUT");
      const renaming = renamingLink || account.renaming;
      renamingLink = false;
      const same = account.userId === session.user.id;
      update({
        status: "in",
        userId: session.user.id,
        email: session.user.email ?? null,
        username: same ? account.username : nameIn(session.user),
        recovering,
        renaming,
        linkProblem: false,
        deleted: false,
      });
      // Supabase asks not to call it again from inside this callback, so wait a beat.
      if (!same) setTimeout(() => void loadUsername(supabase, session.user), 0);
    });
    return supabase;
  })();
  return clientPromise;
}

const nameIn = (user: User) => {
  const name: unknown = user.user_metadata?.username;
  return typeof name === "string" ? name : null;
};

async function loadUsername(supabase: SupabaseClient, user: User) {
  const { data } = await supabase.from("profiles").select("username").eq("id", user.id).maybeSingle();
  const username = (data?.username as string | undefined) ?? nameIn(user);
  if (account.userId !== user.id) return;
  if (username) setPlayerName(username); // also your name in Round Table
  update({ ...account, username });
}

/* ------------------------------------------------------------- what a player can do */

/** null when it worked, otherwise what to tell the player. */
type Result = Promise<string | null>;

/** The page email links come back to. */
const accountPage = () => `${window.location.origin}/account`;

const EMAIL_TAKEN = "That email already has an account. Log in, or reset your password if you forgot it";

/** Supabase's errors, in the game's words. */
export function friendlyError(error: { code?: string; message?: string; status?: number }): string {
  switch (error.code) {
    case "invalid_credentials":
      return "That email and password don't match";
    case "email_not_confirmed":
      return "Confirm your email first: open the link we sent you";
    case "user_already_exists":
    case "email_exists":
      return EMAIL_TAKEN;
    case "weak_password":
      return "That password is too easy to guess. Try a longer one";
    case "same_password":
      return "That's already your password. Pick a different one";
    case "email_address_invalid":
    case "validation_failed":
      return "That doesn't look like a real email address";
    case "email_address_not_authorized":
      return "We can't send email to that address yet";
    case "over_email_send_rate_limit":
    case "over_request_rate_limit":
      return "Too many tries. Wait a few minutes and try again";
    case "PGRST202": // the database doesn't have delete_my_account yet
      return `That didn't work. Write to ${SUPPORT_EMAIL} and we'll delete it for you`;
    case "username_not_ready":
      return `Usernames can't be changed right now. Write to ${SUPPORT_EMAIL} and we'll change it for you`;
    case "23505": // someone else has it
      return "That username is taken";
    case "23514": // not allowed
      return "Please choose a different name";
    case "session_not_found":
    case "session_expired":
      return "That took too long. Ask for a new email";
  }
  // The database refused the new profile: usually someone took the username a moment ago.
  if (/database error saving new user/i.test(error.message ?? "")) return "That username isn't available. Pick another";
  // Supabase couldn't hand the email to the mail service (its SMTP settings, or the day's limit).
  if (/sending .*(email|mail)/i.test(error.message ?? "")) return "We couldn't send the email. Please try again later";
  // It answered, so it isn't the player's connection.
  if (error.status) return "Something went wrong on our side. Please try again in a moment";
  return "Something went wrong. Check your connection and try again";
}

async function attempt(run: (s: SupabaseClient) => Promise<{ error: { code?: string; message?: string } | null }>): Result {
  try {
    const { error } = await run(await client());
    return error ? friendlyError(error) : null;
  } catch {
    return friendlyError({});
  }
}

/** One account per email (Supabase ignores capitals, so Me@x.com and me@x.com are the same). */
export async function signUp(username: string, email: string, password: string): Result {
  let taken = false;
  const problem = await attempt(async (s) => {
    const { data, error } = await s.auth.signUp({ email, password, options: { data: { username }, emailRedirectTo: accountPage() } });
    // For an email that's already used, Supabase reports no error, just a user with no way to log in.
    taken = !error && data.user?.identities?.length === 0;
    if (!error && !taken && data.user) holdGuestGames(data.user.id);
    return { error };
  });
  return problem ?? (taken ? EMAIL_TAKEN : null);
}

export const resendConfirmation = (email: string): Result =>
  attempt((s) => s.auth.resend({ type: "signup", email, options: { emailRedirectTo: accountPage() } }));

export const logIn = (email: string, password: string): Result => attempt((s) => s.auth.signInWithPassword({ email, password }));

/** Logs out on this device only. */
export const logOut = (): Result => attempt((s) => s.auth.signOut({ scope: "local" }));

/**
 * Deletes the account, its username and every saved game, for good. Asks for the password again,
 * in case someone else is using a device that was left logged in.
 */
export async function deleteAccount(password: string): Result {
  const { email, userId } = account;
  if (!email || !userId) return friendlyError({});
  const wrong = await logIn(email, password);
  if (wrong) return wrong === friendlyError({ code: "invalid_credentials" }) ? "That's not your password" : wrong;
  const problem = await attempt((s) => s.rpc("delete_my_account").then(({ error }) => ({ error })) as Promise<{ error: { code?: string; message?: string } | null }>);
  if (problem) return problem;
  forgetGames(userId);
  forgetPlayerName();
  await logOut();
  update({ ...LOGGED_OUT, deleted: true });
  return null;
}

export const sendPasswordReset = (email: string): Result =>
  attempt((s) => s.auth.resetPasswordForEmail(email, { redirectTo: accountPage() }));

export async function setNewPassword(password: string): Result {
  const problem = await attempt((s) => s.auth.updateUser({ password }));
  if (!problem) update({ ...account, recovering: false });
  return problem;
}

/**
 * For "Forgot your username?": emails a link that logs them in and shows their username, with
 * the choice of a new one. An email without an account counts as sent, like a password reset
 * does, so nobody can use this to find out who plays.
 */
export const sendUsernameLink = (email: string): Result =>
  attempt(async (s) => {
    const { error } = await s.auth.signInWithOtp({ email, options: { shouldCreateUser: false, emailRedirectTo: accountPage() } });
    return { error: error?.code === "otp_disabled" || error?.code === "user_not_found" ? null : error };
  });

/** Leaves the "Your username" step and shows the account. */
export const keepUsername = () => update({ ...account, renaming: false });

/** Gives the logged-in player a new username. The database checks again that it's free and allowed. */
export async function changeUsername(username: string): Result {
  const { userId } = account;
  const problem = await attempt(async (s) => {
    const { error } = await s.rpc("change_username", { new_name: username });
    if (error?.code === "PGRST202") return { error: { code: "username_not_ready" } }; // schema.sql hasn't been run again
    // The saved login has a copy of the old name: get a fresh one. If that fails it fixes itself within the hour.
    if (!error) await s.auth.refreshSession().catch(() => null);
    return { error };
  });
  if (problem) return problem;
  if (account.userId === userId) {
    setPlayerName(username);
    update({ ...account, username, renaming: false });
  }
  return null;
}

/** true / false, or null if we couldn't check (the database checks again anyway). */
export async function isUsernameFree(username: string): Promise<boolean | null> {
  try {
    const { data, error } = await (await client()).rpc("username_available", { name: username });
    return error ? null : Boolean(data);
  } catch {
    return null;
  }
}
