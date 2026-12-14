import Link from "next/link";
import { cookies } from "next/headers";
import { ArrowLeft, MailCheck } from "lucide-react";
import { StudyBackdrop } from "@/components/study-backdrop";
import { PreferencesMenu } from "@/components/preferences-menu";
import { SIGN_IN_LINK_COOKIE } from "@/server/mailer";
import { getLocale, getTheme } from "@/lib/i18n/server";
import { getT } from "@/lib/i18n/server";

export const metadata = { title: "Check your email" };

export default async function CheckEmailPage() {
  const t = await getT();
  const signInLink = (await cookies()).get(SIGN_IN_LINK_COOKIE)?.value;
  return (
    <main className="relative isolate flex flex-1 items-center justify-center overflow-hidden px-4 py-16">
      <StudyBackdrop variant="quiet" margin={false} />
      <div className="absolute top-4 right-4"><PreferencesMenu theme={await getTheme()} locale={await getLocale()} /></div>
      <div className="card w-full max-w-sm text-center">
        <span aria-hidden className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-brand-50 text-brand-ink"><MailCheck size={24} /></span>
        <h1 className="text-xl font-semibold">{signInLink ? t("Your sign-in link") : t("Check your email")}</h1>
        <p className="mt-2 text-sm text-slate-600">{signInLink ? t("The link below expires in 30 minutes and works once.") : t("We sent you a sign-in link. It expires in 30 minutes and works once.")}</p>
        {signInLink ? (
          <div className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-left text-xs text-amber-900">
            <p>{t("This server's mailbox cannot deliver to a real inbox yet, so the sign-in link is shown here. It expires in 30 minutes and works once.")}</p>
            <a href={signInLink} className="mt-2 inline-block font-medium text-brand-ink underline">{t("Open the sign-in link")}</a>
          </div>
        ) : process.env.NODE_ENV !== "production" && !process.env.EMAIL_SERVER ? (
          <p className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">{t("Development mode: no email server is set, so the link was printed in the terminal running")}{" "}<code>npm run dev</code>.
          </p>
        ) : null}
        <Link href="/signin" className="btn-ghost btn-sm mt-6">
          <ArrowLeft />{t("Use a different method")}</Link>
      </div>
    </main>
  );
}
