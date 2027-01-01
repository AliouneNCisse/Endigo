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

/**
 * Behavior: Changes who is logged in, and tells every part of the page that shows it.
 * Exceptions: None.
 * Returns: Nothing.
 * Parameters:
 *   next - the new state
 */
function update(next: Account) {
  account = next;
  listeners.forEach((l) => l());
}

/**
 * Behavior: Gives who is logged in on this device.
 * Exceptions: None.
 * Returns: The account. Always the same object until something changes.
 * Parameters: None.
 */
export const getAccount = () => account;
/**
 * Behavior: Gives what the server renders. It can't know who's logged in.
 * Exceptions: None.
 * Returns: "loading" if accounts are set up, otherwise "off".
 * Parameters: None.
 */
export const getServerAccount = () => (URL_ && KEY ? LOADING : OFF);

/**
 * Behavior: Calls a function whenever the account changes. The first use also starts checking
 *   whether this device is logged in.
 * Exceptions: None.
 * Returns: A function that stops it.
 * Parameters:
 *   onChange - what to call
 */
export function subscribeAccount(onChange: () => void): () => void {
  listeners.add(onChange);
  if (account.status !== "off") void client();
  return () => listeners.delete(onChange);
}

/**
 * Behavior: Gives the connection to Supabase, which is loaded the first time it's needed. It also
 *   notices when the page was opened from an email link.
 * Exceptions: Rejects if accounts aren't set up, or Supabase's code can't be downloaded.
 * Returns: The connection. Always the same one.
 * Parameters: None.
 */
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

/**
 * Behavior: Reads the username out of Supabase's own record of a user.
 * Exceptions: None.
 * Returns: The username, or null if there isn't one.
 * Parameters:
 *   user - the user, from Supabase
 */
const nameIn = (user: User) => {
  const name: unknown = user.user_metadata?.username;
  return typeof name === "string" ? name : null;
};

/**
 * Behavior: Looks up a player's username and uses it as their Round Table name too. Does nothing if
 *   someone else has logged in by then.
 * Exceptions: Rejects if there's no connection.
 * Returns: A promise that's done when the name is up to date.
 * Parameters:
 *   supabase - the connection
 *   user - who just logged in
 */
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

/**
 * Behavior: Gives the page that email links come back to.
 * Exceptions: None.
 * Returns: Its full address on this site.
 * Parameters: None.
 */
const accountPage = () => `${window.location.origin}/account`;

const EMAIL_TAKEN = "That email already has an account. Log in, or reset your password if you forgot it";

/**
 * Behavior: Puts Supabase's errors into the game's words.
 * Exceptions: None.
 * Returns: What to tell the player.
 * Parameters:
 *   error - the error's code, message and HTTP status. All empty means nothing answered.
 */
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

/**
 * Behavior: Runs something on Supabase and turns anything that goes wrong into a message.
 * Exceptions: None. Errors become the message.
 * Returns: null if it worked, otherwise what to tell the player.
 * Parameters:
 *   run - what to do with the connection
 */
async function attempt(run: (s: SupabaseClient) => Promise<{ error: { code?: string; message?: string } | null }>): Result {
  try {
    const { error } = await run(await client());
    return error ? friendlyError(error) : null;
  } catch {
    return friendlyError({});
  }
}

/**
 * Behavior: Makes an account and emails a link to confirm it. Games played here while logged out
 *   are kept for it. There's one account per email, whatever the capitals.
 * Exceptions: None. Errors become the message.
 * Returns: null if it worked, otherwise what to tell the player.
 * Parameters:
 *   username - the name they chose
 *   email - their address
 *   password - their password
 */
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

/**
 * Behavior: Sends the confirmation email again.
 * Exceptions: None. Errors become the message.
 * Returns: null if it worked, otherwise what to tell the player.
 * Parameters:
 *   email - the address they signed up with
 */
export const resendConfirmation = (email: string): Result =>
  attempt((s) => s.auth.resend({ type: "signup", email, options: { emailRedirectTo: accountPage() } }));

/**
 * Behavior: Logs a player in on this device.
 * Exceptions: None. Errors become the message.
 * Returns: null if it worked, otherwise what to tell the player.
 * Parameters:
 *   email - their address
 *   password - their password
 */
export const logIn = (email: string, password: string): Result => attempt((s) => s.auth.signInWithPassword({ email, password }));

/**
 * Behavior: Logs out on this device only.
 * Exceptions: None. Errors become the message.
 * Returns: null if it worked, otherwise what to tell the player.
 * Parameters: None.
 */
export const logOut = (): Result => attempt((s) => s.auth.signOut({ scope: "local" }));

/**
 * Behavior: Deletes the logged-in player's account, username and every saved game, for good. Asks
 *   for the password again, in case someone else is using a device that was left logged in.
 * Exceptions: None. Errors become the message.
 * Returns: null if it worked, otherwise what to tell the player.
 * Parameters:
 *   password - their password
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

/**
 * Behavior: Emails a link to choose a new password. An email without an account counts as sent.
 * Exceptions: None. Errors become the message.
 * Returns: null if it worked, otherwise what to tell the player.
 * Parameters:
 *   email - their address
 */
export const sendPasswordReset = (email: string): Result =>
  attempt((s) => s.auth.resetPasswordForEmail(email, { redirectTo: accountPage() }));

/**
 * Behavior: Changes the logged-in player's password, and ends the "choose a new password" step.
 * Exceptions: None. Errors become the message.
 * Returns: null if it worked, otherwise what to tell the player.
 * Parameters:
 *   password - the new one
 */
export async function setNewPassword(password: string): Result {
  const problem = await attempt((s) => s.auth.updateUser({ password }));
  if (!problem) update({ ...account, recovering: false });
  return problem;
}

/**
 * Behavior: Emails a link that logs a player in and shows their username, with the choice of a new
 *   one. An email without an account counts as sent, like a password reset does, so nobody can use
 *   this to find out who plays.
 * Exceptions: None. Errors become the message.
 * Returns: null if it worked, otherwise what to tell the player.
 * Parameters:
 *   email - their address
 */
export const sendUsernameLink = (email: string): Result =>
  attempt(async (s) => {
    const { error } = await s.auth.signInWithOtp({ email, options: { shouldCreateUser: false, emailRedirectTo: accountPage() } });
    return { error: error?.code === "otp_disabled" || error?.code === "user_not_found" ? null : error };
  });

/**
 * Behavior: Leaves the "Your username" step and shows the account.
 * Exceptions: None.
 * Returns: Nothing.
 * Parameters: None.
 */
export const keepUsername = () => update({ ...account, renaming: false });

/**
 * Behavior: Gives the logged-in player a new username. The database checks again that it's free and
 *   allowed.
 * Exceptions: None. Errors become the message.
 * Returns: null if it worked, otherwise what to tell the player.
 * Parameters:
 *   username - the new one
 */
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

/**
 * Behavior: Asks the database whether a username can be taken.
 * Exceptions: None.
 * Returns: Whether it can, or null if we couldn't check (the database checks again anyway).
 * Parameters:
 *   username - the name
 */
export async function isUsernameFree(username: string): Promise<boolean | null> {
  try {
    const { data, error } = await (await client()).rpc("username_available", { name: username });
    return error ? null : Boolean(data);
  } catch {
    return null;
  }
}
