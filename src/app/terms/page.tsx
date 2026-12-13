import Link from "next/link";
import { LegalPage, supportEmail } from "@/components/legal-page";
import { getT } from "@/lib/i18n/server";

export const metadata = { title: "Terms of Service" };

export default async function TermsPage() {
  const t = await getT();
  return (
    <LegalPage title={t("Terms of Service")}>
      <p>{t("These terms govern your use of TuitionHub, an online platform that lets tutors and coaching centres (&ldquo;portal owners&rdquo;) run a private portal for their students. By creating a portal or signing in, you agree to these terms.")}</p>
      <h2>{t("1. Accounts")}</h2>
      <ul>
        <li>{t("You sign in with Google or a one-time email link. Keep access to your email account secure; you are responsible for activity under your account.")}</li>
        <li>{t("Portal owners must provide accurate information and be at least 18 years old, or the age of majority where they live.")}</li>
        <li>{t("Students join a portal only by invitation from its owner.")}</li>
      </ul>
      <h2>{t("2. Portal owners' responsibilities")}</h2>
      <ul>
        <li>{t("You decide what student information to collect and you must have a lawful basis to do so, including consent from a parent or guardian where the law requires it.")}</li>
        <li>{t("You are responsible for the accuracy of attendance records, marks and results you publish.")}</li>
        <li>{t("You must not upload unlawful, harmful or infringing content, or use the service to send spam.")}</li>
      </ul>
      <h2>{t("3. Acceptable use")}</h2>
      <p>{t("Do not attempt to access other portals' data, probe or disrupt the service, bypass rate limits, or reverse-engineer it except where the law allows. We may suspend accounts or portals that break these terms or put others at risk.")}</p>
      <h2>{t("4. Online exams")}</h2>
      <p>{t("Browser-based exams cannot prevent every form of cheating. TuitionHub enforces time limits on the server, but does not provide proctoring or identity verification.")}</p>
      <h2>{t("5. Your data")}</h2>
      <p>{t("Portal owners own their portal's content. We process it to provide the service as described in our")}{" "}<Link href="/privacy" className="text-brand-ink underline">{t("Privacy Policy")}</Link>{t(". Owners can export their portal's data at any time from Settings.")}</p>
      <h2>{t("6. Fees")}</h2>
      <p>{t("The service is currently offered on a trial basis. If paid plans are introduced, we will give notice and the price will be shown before you are charged.")}</p>
      <h2>{t("7. Availability and changes")}</h2>
      <p>{t("We aim for high availability and keep regular backups, but the service is provided &ldquo;as is&rdquo; without guarantees. We may change features; we will give reasonable notice of material changes to these terms.")}</p>
      <h2>{t("8. Termination")}</h2>
      <p>{t("You may stop using the service at any time and ask us to delete your portal. We may suspend or end access for serious or repeated breaches.")}</p>
      <h2>{t("9. Liability")}</h2>
      <p>{t("To the extent permitted by law, our liability is limited to the amount you paid us in the 12 months before the claim. Nothing limits liability that cannot be limited by law.")}</p>
      <h2>{t("10. Contact")}</h2>
      <p>{t("Questions about these terms:")}{" "}<a className="text-brand-ink underline" href={`mailto:${supportEmail()}`}>{supportEmail()}</a>.</p>
    </LegalPage>
  );
}
