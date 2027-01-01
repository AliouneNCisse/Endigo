import type { Metadata } from "next";
import Link from "@/shared/Link";
import type { ReactNode } from "react";
import { LIVE } from "@/features/match/live";
import { MIN_AGE } from "@/lib/accountRules";
import { SUPPORT_EMAIL } from "@/lib/contact";

/**
 * This has to stay true. Update it (and the date) before adding ads, analytics, the live Round
 * Table server, or any new service that handles players' information.
 */
const UPDATED = "January 1, 2027";

export const metadata: Metadata = { title: "Endigo: Privacy policy" };

export default function Privacy() {
  return (
    <>
      <header className="border-b border-line">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-5 py-3">
          <Link href="/" className="font-display text-xl font-bold tracking-[0.06em] md:text-2xl">
            ENDIGO
          </Link>
          <Link href="/" className="flex h-11 items-center rounded-xl border border-line px-4 text-sm font-bold hover:border-amber">
            Play
          </Link>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-5 py-8 leading-relaxed text-soft md:py-12">
        <div>
          <h1 className="font-display text-3xl font-bold text-paper md:text-5xl">Privacy policy</h1>
          <p className="mt-2 text-sm text-muted">Last updated {UPDATED}</p>
        </div>

        <ul className="flex list-disc flex-col gap-1 rounded-2xl border border-line bg-surface p-5 pl-9 text-paper">
          <li>You can play without an account.</li>
          <li>An account needs an email, a username and a password, plus a quick age check that we don&apos;t keep.</li>
          <li>We don&apos;t show ads, track you around the web, or sell your information.</li>
          <li>You can delete your account, and everything in it, whenever you want.</li>
        </ul>

        <Section title="If you play without an account">
          <p>
            Your settings, the round you&apos;re playing, today&apos;s result and games waiting to be saved stay in your own browser. We
            don&apos;t receive them. You can remove them by clearing your browser&apos;s data for this site.
          </p>
          <p>
            We count how many games are finished and how many browsers play each day, and if something breaks, the site reports what went
            wrong and on which page. We only keep totals and error messages, without anything that says who you are. If your browser sends a
            &quot;Do Not Track&quot; or Global Privacy Control signal, we don&apos;t collect even that.
          </p>
          <p>
            To see how many people are playing at the moment, an open game tells us once a minute that it&apos;s open and which mode is being
            played. It sends a random number with it, so that nobody is counted twice. The number isn&apos;t linked to you or your
            account, your browser forgets it when you close the tab, and we delete it a few minutes later.
          </p>
          <p>
            Like every website, ours receives your internet (IP) address and browser type when you load a page. We use them to send you
            the page and to stop abuse, not to work out who you are.
          </p>
        </Section>

        <Section title="If you make an account">
          <p>We store:</p>
          <ul className="flex list-disc flex-col gap-1 pl-5">
            <li>
              <b className="text-paper">Your email,</b> to log you in, confirm it&apos;s yours and reset your password. We don&apos;t send
              newsletters.
            </li>
            <li>
              <b className="text-paper">Your password,</b> scrambled so that nobody can read it, including us.
            </li>
            <li>
              <b className="text-paper">Your username and finished games</b> (scores, words, categories and dates), to show your stats.
            </li>
            <li>
              <b className="text-paper">When you logged in,</b> with the IP address and browser type, to keep accounts secure.
            </li>
          </ul>
          <p>
            Games you finished in the last day without an account are added when you log in. In Round Table, the players at your table can
            see the name you use. On the daily leaderboard, everyone can see your username and daily scores, but only if you choose to
            join it. You can leave it again at any time.
          </p>
          <p>
            Anyone logged in can find you by your exact username and see when you joined. If you add friends, you can see each other&apos;s
            scores and stats in every mode, whether or not you&apos;re on the leaderboard. We keep your friends, requests and blocked
            players for that. If you report a username, we keep who reported it, to check the name and stop false reports. We never tell the
            other player. All of it goes when you delete your account.
          </p>
        </Section>

        <Section title="Who helps us run Endigo">
          <p>These companies handle information for us, only to do these jobs:</p>
          <ul className="flex list-disc flex-col gap-1 pl-5">
            <li>
              <b className="text-paper">Vercel</b> runs the website.
            </li>
            <li>
              <b className="text-paper">Supabase</b> stores accounts and saved games.
            </li>
            {LIVE && (
              <li>
                <b className="text-paper">Cloudflare</b> runs online Round Table games. It gets the name you play with and your answers, and
                forgets them after the game.
              </li>
            )}
            <li>
              <b className="text-paper">An email service</b> delivers confirmation and password emails.
            </li>
          </ul>
          <p>
            We don&apos;t share your information with anyone else, unless the law requires it.
          </p>
          <p>These companies may store information in the United States or other countries.</p>
        </Section>

        <Section title="Cookies and tracking">
          <p>
            We don&apos;t use advertising or tracking cookies. Your browser&apos;s storage remembers your settings and keeps you logged in.
            It also remembers the last day you played, so that we count each browser once a day. That date stays in your browser. Nobody else
            collects information about you on our site to follow you to other sites.
          </p>
        </Section>

        <Section title="Children">
          <p>
            You must be {MIN_AGE} or older to make an account. We ask for your date of birth when you sign up, check it in your
            browser, and don&apos;t keep it. If you&apos;re too young, your browser only remembers that until you close the page. Younger
            players can play without an account.
          </p>
          <p>
            If you think a child under {MIN_AGE} has made an account, write to <Mail /> and we&apos;ll delete it.
          </p>
        </Section>

        <Section title="Keeping, seeing and deleting your information">
          <p>
            We keep your account until you delete it. To do that, open{" "}
            <Link href="/account" className="text-amber underline-offset-4 hover:underline">
              your account
            </Link>{" "}
            and choose &quot;Delete my account&quot;. Your email, username and games are removed right away. Copies in our providers&apos;
            backups and security logs can last a little longer before they&apos;re cleared.
          </p>
          <p>
            You can change your username there too. Write to <Mail /> to get a copy of your information, correct it, or have it deleted. We
            may ask you to write from the email on your account, so that nobody else can do it for you.
          </p>
        </Section>

        <Section title="If you live in the EU, the UK or somewhere similar">
          <p>
            We use your account information to give you the account you asked for, and technical information because we have a legitimate
            interest in keeping the site working and safe. You can ask to see, correct, move, limit or delete your information, or object
            to how we use it. You can also complain to your country&apos;s data protection authority.
          </p>
        </Section>

        <Section title="Keeping it safe">
          <p>
            Connections are encrypted, and each account can only read its own games. No website can promise perfect security. If your
            information is ever exposed, we&apos;ll tell you.
          </p>
        </Section>

        <Section title="Changes and questions">
          <p>
            If this policy changes, we&apos;ll update this page and the date at the top. If it&apos;s a big change, we&apos;ll also say so
            in the game or by email. Questions? Write to <Mail />.
          </p>
        </Section>
      </main>
    </>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="font-display text-xl font-bold text-paper md:text-2xl">{title}</h2>
      {children}
    </section>
  );
}

function Mail() {
  return (
    <a href={`mailto:${SUPPORT_EMAIL}`} className="text-amber underline-offset-4 hover:underline">
      {SUPPORT_EMAIL}
    </a>
  );
}
