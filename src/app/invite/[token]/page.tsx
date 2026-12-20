import Link from "next/link";
import { redirect } from "next/navigation";
import { signOut } from "@/lib/auth";
import { getCurrentUser } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { AppError } from "@/server/errors";
import { acceptInvitation, getInvitationPreview } from "@/server/services/invitations";
import { SubmitButton } from "@/components/submit-button";
import { StudyBackdrop } from "@/components/study-backdrop";
import { PreferencesMenu } from "@/components/preferences-menu";
import { getLocale, getTheme } from "@/lib/i18n/server";
import { Logo } from "@/components/logo";
import { LogIn, UserCheck, UserRoundCog } from "lucide-react";
import { LIMITS, rateLimit, retryMessage } from "@/server/rate-limit";
import { getT } from "@/lib/i18n/server";

export const metadata = { title: "Accept invitation", robots: { index: false } };

const STATE_MESSAGE = {
  expired: "This invitation has expired. Ask for a new one.",
  revoked: "This invitation was cancelled. Ask for a new one.",
  accepted: "This invitation has already been used.",
  unavailable: "This portal is currently unavailable.",
} as const;

export default async function InvitePage(props: PageProps<"/invite/[token]">) {
  const t = await getT();
  const { token } = await props.params;
  const sp = await props.searchParams;
  const invite = await getInvitationPreview(db, token);
  const user = await getCurrentUser();
  const here = `/invite/${token}`;

  async function accept() {
    "use server";
    const u = await getCurrentUser();
    if (!u) redirect(`/signin?callbackUrl=${encodeURIComponent(here)}`);
    const limit = await rateLimit(db, `invite-accept:user:${u.id}`, LIMITS.inviteAcceptPerUser);
    if (!limit.ok) redirect(`${here}?error=${encodeURIComponent(retryMessage(limit))}`);
    let slug: string;
    try {
      slug = (await acceptInvitation(db, { token, userId: u.id, userEmail: u.email })).tenantSlug;
    } catch (err) {
      if (err instanceof AppError) redirect(`${here}?error=${encodeURIComponent(err.message)}`);
      throw err;
    }
    redirect(`/p/${slug}?joined=1`);
  }

  async function switchAccount() {
    "use server";
    await signOut({ redirectTo: `/signin?callbackUrl=${encodeURIComponent(here)}` });
  }

  const error = typeof sp.error === "string" ? sp.error.slice(0, 300) : null;
  const emailMatches = user?.email?.toLowerCase() === invite?.email.toLowerCase();

  return (
    <main className="relative isolate flex flex-1 items-center justify-center overflow-hidden px-4 py-16">
      <StudyBackdrop variant="quiet" margin={false} />
      <div className="absolute top-4 right-4"><PreferencesMenu theme={await getTheme()} locale={await getLocale()} /></div>
      <div className="w-full max-w-md">
        <Link href="/" className="mx-auto mb-8 flex w-fit rounded-lg" aria-label={t("TuitionHub home")}>
          <Logo className="text-xl" />
        </Link>
        <div className="card space-y-5">
          {!invite ? (
            <>
              <h1 className="text-lg font-semibold">{t("Invitation not found")}</h1>
              <p className="text-sm text-slate-600">{t("This link isn't valid. Check you copied the whole link, or ask your teacher for a new one.")}</p>
            </>
          ) : invite.state !== "valid" ? (
            <>
              <h1 className="text-lg font-semibold">{invite.tenantName}</h1>
              <p className="text-sm text-slate-600">{t(STATE_MESSAGE[invite.state])}</p>
              {invite.state === "accepted" && <Link href="/portals" className="btn-primary">{t("Go to my portals")}</Link>}
            </>
          ) : (
            <>
              <div>
                <p className="text-sm text-slate-500">{t("You're invited to")}</p>
                <h1 className="text-xl font-semibold">{invite.tenantName}</h1>
                {invite.role === "TEACHER"
                  ? <p className="mt-1 text-sm text-slate-600">{t("as a teacher")}</p>
                  : invite.studentName && <p className="mt-1 text-sm text-slate-600">{t("as student")}{" "}<strong>{invite.studentName}</strong></p>}
              </div>
              {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
              {!user ? (
                <>
                  <p className="text-sm text-slate-600">{t("Sign in with")}{" "}<strong>{invite.email}</strong>{" "}{t("to activate your account. You can use Google (if it's a Google address) or get a sign-in link by email.")}</p>
                  <Link href={`/signin?callbackUrl=${encodeURIComponent(here)}`} className="btn-primary w-full"><LogIn />{t("Sign in to accept")}</Link>
                </>
              ) : emailMatches ? (
                <form action={accept}>
                  <SubmitButton className="btn-primary w-full" pendingText={t("Joining…")}><UserCheck />{t("Accept and join")}</SubmitButton>
                </form>
              ) : (
                <>
                  <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">{t("You're signed in as")}{" "}<strong>{user.email}</strong>{t(", but this invitation is for")}{" "}<strong>{invite.email}</strong>.
                  </p>
                  <form action={switchAccount}>
                    <SubmitButton className="btn-secondary w-full"><UserRoundCog />{t("Sign in with a different account")}</SubmitButton>
                  </form>
                </>
              )}
            </>
          )}
        </div>
      </div>
    </main>
  );
}
