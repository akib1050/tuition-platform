import { LegalPage, supportEmail } from "@/components/legal-page";
import { getT } from "@/lib/i18n/server";

export const metadata = { title: "Support" };

const FAQ = [
  ["I didn't get my sign-in email.", "Check your spam folder and that you typed the address correctly. Links expire after 30 minutes and work once; request a new one if needed."],
  ["A student can't accept their invitation.", "The invitation only works for the email address it was sent to. Ask the student to sign in with exactly that address, or send a new invitation to the address they use."],
  ["My internet dropped during an exam.", "Your answers are saved as you go. Reopen the exam from the portal to continue — the timer keeps running, so return quickly."],
  ["How do I export my portal's data?", "Portal owners: Settings → Export data downloads everything as a file."],
  ["How do I delete my portal?", "Email us from the owner's address and we'll confirm and delete it."],
] as const;

export default async function SupportPage() {
  const t = await getT();
  return (
    <LegalPage title={t("Support")}>
      <p>{t("Email")}{" "}<a className="font-medium text-brand-ink underline" href={`mailto:${supportEmail()}`}>{supportEmail()}</a>{t(". Include your portal address (for example")}{" "}<code>/p/your-portal</code>{t(") and, if you saw an error, the reference code shown on the error page. We aim to reply within one working day.")}</p>
      <h2>{t("Common questions")}</h2>
      <dl className="space-y-4">
        {FAQ.map(([q, a]) => (
          <div key={q}>
            <dt className="font-medium text-slate-900">{q}</dt>
            <dd className="mt-1">{a}</dd>
          </div>
        ))}
      </dl>
    </LegalPage>
  );
}
