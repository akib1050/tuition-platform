import Link from "next/link";
import { redirect } from "next/navigation";
import { z } from "zod";
import { AuthError } from "next-auth";
import { signIn, googleEnabled } from "@/lib/auth";
import { getCurrentUser } from "@/lib/auth/guards";
import { safeCallbackUrl } from "@/lib/safe-redirect";
import { SubmitButton } from "@/components/submit-button";
import { db } from "@/lib/db";
import { clientIp } from "@/lib/client-ip";
import { LIMITS, rateLimit } from "@/server/rate-limit";
import { brandStyle } from "@/lib/brand";
import { StudyBackdrop } from "@/components/study-backdrop";
import { PreferencesMenu } from "@/components/preferences-menu";
import { getLocale, getTheme } from "@/lib/i18n/server";
import { Logo } from "@/components/logo";
import { Mail } from "lucide-react";
import { getT } from "@/lib/i18n/server";

export const metadata = { title: "Sign in" };

const ERRORS: Record<string, string> = {
  AccessDenied: "Sign-in was not allowed. Your Google email must be verified, and your account must be active.",
  Verification: "That sign-in link has expired or was already used. Request a new one.",
  InvalidEmail: "Enter a valid email address.",
  RateLimited: "Too many sign-in links requested. Please wait a few minutes and try again.",
  Default: "Something went wrong signing you in. Please try again.",
};

export default async function SignInPage(props: PageProps<"/signin">) {
  const t = await getT();
  const sp = await props.searchParams;
  const callbackUrl = safeCallbackUrl(sp.callbackUrl);
  if (await getCurrentUser()) redirect(callbackUrl);
  const errorKey = typeof sp.error === "string" ? sp.error : undefined;
  // Coming from a portal link? Show that portal's public name and branding.
  const portalMatch = /^\/(p|join)\/([a-z0-9-]{3,40})(?:[/?]|$)/.exec(callbackUrl);
  const portalSlug = portalMatch?.[2];
  const joining = portalMatch?.[1] === "join";
  const portal = portalSlug
    ? await db.tenant.findFirst({ where: { slug: portalSlug, status: "ACTIVE" }, select: { name: true, logoUrl: true, brandColor: true, description: true } })
    : null;
  const error = errorKey ? (ERRORS[errorKey] ?? ERRORS.Default) : undefined;

  async function google() {
    "use server";
    await signIn("google", { redirectTo: callbackUrl });
  }

  async function emailLink(formData: FormData) {
    "use server";
    const email = z.email().safeParse(String(formData.get("email") ?? "").trim().toLowerCase());
    if (!email.success) redirect(`/signin?error=InvalidEmail&callbackUrl=${encodeURIComponent(callbackUrl)}`);
    const [byEmail, byIp] = await Promise.all([
      rateLimit(db, `signin:email:${email.data}`, LIMITS.signinPerEmail),
      rateLimit(db, `signin:ip:${await clientIp()}`, LIMITS.signinPerIp),
    ]);
    if (!byEmail.ok || !byIp.ok) redirect(`/signin?error=RateLimited&callbackUrl=${encodeURIComponent(callbackUrl)}`);
    try {
      await signIn("nodemailer", { email: email.data, redirectTo: callbackUrl });
    } catch (err) {
      if (err instanceof AuthError) redirect(`/signin?error=Default&callbackUrl=${encodeURIComponent(callbackUrl)}`);
      throw err;
    }
  }

  return (
    <main className="brand-scope relative isolate flex flex-1 items-center justify-center overflow-hidden px-4 py-16" style={brandStyle(portal?.brandColor)}>
      <StudyBackdrop variant="quiet" margin={false} />
      <div className="absolute top-4 right-4"><PreferencesMenu theme={await getTheme()} locale={await getLocale()} /></div>
      <div className="w-full max-w-sm">
        {portal ? (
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
        ) : (
          <Link href="/" className="mx-auto mb-8 flex w-fit rounded-lg" aria-label={t("TuitionHub home")}>
            <Logo className="text-xl" />
          </Link>
        )}
        <div className="card space-y-6 shadow-[0_18px_40px_-20px_rgba(29,63,184,0.35)]">
          <div>
            <h1 className="text-xl font-semibold">{portal ? `Sign in to ${portal.name}` : t("Sign in")}</h1>
            <p className="mt-1 text-sm text-slate-600">{portal
              ? joining
                ? t("Sign in with your own email. Next, you'll send your request to join.")
                : t("Students: use the email address your teacher invited.")
              : t("Teachers and students use the same sign-in.")}</p>
          </div>
          {error && (
            <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </p>
          )}
          {googleEnabled ? (
            <form action={google}>
              <SubmitButton className="btn-secondary w-full" pendingText={t("Redirecting to Google…")}>
                <GoogleIcon />{" "}{t("Continue with Google")}</SubmitButton>
            </form>
          ) : process.env.NODE_ENV !== "production" ? (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">{t("Development: Google sign-in is not configured. Set AUTH_GOOGLE_ID and AUTH_GOOGLE_SECRET.")}</p>
          ) : null}
          {googleEnabled && (
            <div className="flex items-center gap-3 text-xs text-slate-400">
              <span className="h-px flex-1 bg-slate-200" />{" "}{t("or get a link by email")}{" "}<span className="h-px flex-1 bg-slate-200" />
            </div>
          )}
          <form action={emailLink} className="space-y-3">
            <label htmlFor="email" className="sr-only">{t("Email")}</label>
            <input id="email" name="email" type="email" required autoComplete="email" placeholder={t("you@example.com")} className="input" />
            <SubmitButton className="btn-primary w-full" pendingText={t("Sending link…")}>
              <Mail />{t("Email me a sign-in link")}</SubmitButton>
          </form>
        </div>
        {portal && <p className="mt-6 text-center text-xs text-slate-500">{t("Powered by")}{" "}<Link href="/" className="link">TuitionHub</Link></p>}
      </div>
    </main>
  );
}

function GoogleIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4">
      <path fill="#EA4335" d="M12 10.2v3.9h5.4c-.2 1.3-1.6 3.9-5.4 3.9-3.3 0-5.9-2.7-5.9-6s2.7-6 5.9-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.4 14.6 2.4 12 2.4 6.7 2.4 2.4 6.7 2.4 12s4.3 9.6 9.6 9.6c5.5 0 9.2-3.9 9.2-9.4 0-.6-.1-1.1-.2-1.6H12z" />
    </svg>
  );
}
