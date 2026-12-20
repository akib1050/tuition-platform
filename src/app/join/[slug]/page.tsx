import Link from "next/link";
import { ArrowRight, LogIn, UserRoundCog, X } from "lucide-react";
import { getCurrentUser } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { brandStyle } from "@/lib/brand";
import { getLocale, getT, getTheme } from "@/lib/i18n/server";
import { getJoinPage } from "@/server/services/join-requests";
import { Logo } from "@/components/logo";
import { Notice, formatDate } from "@/components/ui";
import { PreferencesMenu } from "@/components/preferences-menu";
import { StudyBackdrop } from "@/components/study-backdrop";
import { SubmitButton } from "@/components/submit-button";
import { cancelJoinRequestAction, submitJoinRequestAction, switchAccountAction } from "./actions";
import { JoinForm } from "./join-form";

export const metadata = { title: "Join as a student", robots: { index: false } };

export default async function JoinPage(props: PageProps<"/join/[slug]">) {
  const t = await getT();
  const { slug } = await props.params;
  const sp = await props.searchParams;
  const user = await getCurrentUser();
  const page = await getJoinPage(db, slug, user?.id ?? null);
  const here = `/join/${slug}`;

  if (!page) {
    return (
      <Shell>
        <Link href="/" className="mx-auto mb-8 flex w-fit rounded-lg" aria-label={t("TuitionHub home")}><Logo className="text-xl" /></Link>
        <div className="card space-y-3">
          <h1 className="text-lg font-semibold">{t("This join link isn't active")}</h1>
          <p className="text-sm text-slate-600">{t("The portal may not be taking new students right now. Check the link with your teacher, or ask them to invite you.")}</p>
        </div>
      </Shell>
    );
  }

  const { portal, state } = page;
  return (
    <Shell brandColor={portal.brandColor}>
      <div className="mb-8 flex flex-col items-center gap-3 text-center">
        {portal.logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={portal.logoUrl} alt="" className="h-14 w-14 rounded-xl object-cover" />
        ) : (
          <span aria-hidden className="flex h-14 w-14 items-center justify-center rounded-xl bg-brand-600 text-2xl font-semibold text-white">
            {portal.name.slice(0, 1).toUpperCase()}
          </span>
        )}
        <div>
          <p className="text-xl font-semibold">{portal.name}</p>
          {portal.description && <p className="mt-1 text-sm text-slate-600">{portal.description}</p>}
        </div>
      </div>

      <div className="card space-y-5">
        {!user || !state ? (
          <>
            <div>
              <h1 className="text-lg font-semibold">{t("Join as a student")}</h1>
              <p className="mt-1 text-sm text-slate-600">{t("Sign in, then tell your teacher who you are. You'll get access once they approve your request.")}</p>
            </div>
            <Link href={`/signin?callbackUrl=${encodeURIComponent(here)}`} className="btn-primary w-full"><LogIn />{t("Sign in to continue")}</Link>
          </>
        ) : state.kind === "member" ? (
          <>
            <h1 className="text-lg font-semibold">{t("You're already in this portal")}</h1>
            <Link href={`/p/${portal.slug}`} className="btn-primary w-full">{t("Open portal")}<ArrowRight /></Link>
          </>
        ) : state.kind === "disabled" ? (
          <>
            <h1 className="text-lg font-semibold">{t("Access turned off")}</h1>
            <p className="text-sm text-slate-600">{t("Your access to this portal is turned off. Contact your teacher.")}</p>
          </>
        ) : state.kind === "pending" ? (
          <>
            {sp.sent && <Notice>{t("Request sent.")}</Notice>}
            <div>
              <h1 className="text-lg font-semibold">{t("Waiting for approval")}</h1>
              <p className="mt-1 text-sm text-slate-600">
                {t("You asked to join as {name} on {date}. A teacher will review it, and you'll be notified when you're approved.", {
                  name: state.request.fullName, date: formatDate(state.request.createdAt),
                })}
              </p>
            </div>
            <form action={cancelJoinRequestAction.bind(null, portal.slug)}>
              <SubmitButton className="btn-ghost w-full" pendingText={t("Cancelling…")}><X />{t("Cancel my request")}</SubmitButton>
            </form>
          </>
        ) : (
          <>
            <div>
              <h1 className="text-lg font-semibold">{t("Ask to join as a student")}</h1>
              <p className="mt-1 text-sm text-slate-600">{t("Your teacher will see these details and your email,")}{" "}<strong>{user.email}</strong>.</p>
            </div>
            {state.lastRejection && (
              <Notice tone="amber">
                {t("Your last request was not approved.")}
                {state.lastRejection.reason && <>{" "}{t("Reason:")}{" "}{state.lastRejection.reason}</>}
                {" "}{t("You can send a new one.")}
              </Notice>
            )}
            <JoinForm action={submitJoinRequestAction.bind(null, portal.slug)} defaultName={user.name ?? ""} />
            <form action={switchAccountAction.bind(null, portal.slug)}>
              <SubmitButton className="btn-ghost w-full text-sm"><UserRoundCog />{t("Use a different account")}</SubmitButton>
            </form>
          </>
        )}
      </div>
      <p className="mt-6 text-center text-xs text-slate-500">{t("Powered by")}{" "}<Link href="/" className="link">TuitionHub</Link></p>
    </Shell>
  );
}

async function Shell({ brandColor, children }: { brandColor?: string | null; children: React.ReactNode }) {
  return (
    <main className="brand-scope relative isolate flex flex-1 items-center justify-center overflow-hidden px-4 py-16" style={brandStyle(brandColor)}>
      <StudyBackdrop variant="quiet" margin={false} />
      <div className="absolute top-4 right-4"><PreferencesMenu theme={await getTheme()} locale={await getLocale()} /></div>
      <div className="w-full max-w-md">{children}</div>
    </main>
  );
}
