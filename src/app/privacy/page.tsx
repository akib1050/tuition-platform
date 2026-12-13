import { LegalPage, supportEmail } from "@/components/legal-page";
import { getT } from "@/lib/i18n/server";

export const metadata = { title: "Privacy Policy" };

export default async function PrivacyPage() {
  const t = await getT();
  return (
    <LegalPage title={t("Privacy Policy")}>
      <p>{t("This policy explains what personal data TuitionHub handles, why, and the choices you have.")}</p>
      <h2>{t("Who is responsible")}</h2>
      <p>{t("For student and class information inside a portal, the")}{" "}<strong>{t("portal owner")}</strong>{" "}{t("(the tutor or coaching centre) decides what is collected and why, and TuitionHub processes it on their behalf. For account and platform data (such as sign-in details), TuitionHub is responsible.")}</p>
      <h2>{t("What we collect")}</h2>
      <ul>
        <li><strong>{t("Account data:")}</strong>{" "}{t("name, email address, profile picture from Google (if you use Google sign-in), and sign-in sessions.")}</li>
        <li><strong>{t("Portal data entered by owners:")}</strong>{" "}{t("student names, student IDs, contact and guardian details, class enrolments, attendance, exam answers, marks and feedback.")}</li>
        <li><strong>{t("Technical data:")}</strong>{" "}{t("server logs (IP address, browser, time of request) kept for security and troubleshooting, and an activity log of important actions.")}</li>
      </ul>
      <h2>{t("How we use it")}</h2>
      <ul>
        <li>{t("To provide the portal: sign-in, attendance, exams, results and notifications.")}</li>
        <li>{t("To keep the service secure: rate limiting, abuse prevention, audit logs.")}</li>
        <li>{t("To send service emails such as sign-in links, invitations and result notifications. We do not send marketing email without consent, and we never sell personal data.")}</li>
      </ul>
      <h2>{t("Who can see what")}</h2>
      <ul>
        <li>{t("Each portal is isolated: people in one portal cannot see another portal's data.")}</li>
        <li>{t("Students see only their own records, and only results their teacher has published.")}</li>
        <li>{t("Platform administrators see operational information (portal names, counts, owner contact) but not students' academic records, except when needed to investigate a problem you report.")}</li>
      </ul>
      <h2>{t("Service providers")}</h2>
      <p>{t("We use hosting, database, and email providers to run the service. They process data only on our instructions and under appropriate safeguards. The current list is available on request.")}</p>
      <h2>{t("Retention")}</h2>
      <p>{t("Portal data is kept while the portal is active. When an owner asks us to delete a portal, its data is deleted from the live database within 30 days and from backups as they expire (within 35 days). Server logs are kept for up to 30 days.")}</p>
      <h2>{t("Children")}</h2>
      <p>{t("Many students are under 18. Portal owners are responsible for obtaining consent from a parent or guardian where required, and for collecting only the information they need.")}</p>
      <h2>{t("Your rights")}</h2>
      <p>{t("Depending on where you live, you can ask to access, correct, export or delete your data. Students should contact their portal owner first; we will help owners respond. Contact us at")}{" "}<a className="text-brand-ink underline" href={`mailto:${supportEmail()}`}>{supportEmail()}</a>.</p>
      <h2>{t("Security")}</h2>
      <p>{t("Data is encrypted in transit (HTTPS) and at rest by our database provider, access is restricted by role and portal, and we keep backups that are regularly test-restored.")}</p>
      <h2>{t("Changes")}</h2>
      <p>{t("We will post updates here and notify portal owners of significant changes.")}</p>
    </LegalPage>
  );
}
