import Link from "next/link";
import { BarChart3, Bell, CalendarCheck, ClipboardList, Lock, Smartphone, UserPlus, Users } from "lucide-react";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { StudyBackdrop } from "@/components/study-backdrop";
import { RegisterPreview } from "@/components/register-preview";
import { getCurrentUser } from "@/lib/auth/guards";
import { getT } from "@/lib/i18n/server";

const STEPS = [
  { title: "Open your portal", body: "Pick a name and an address like /p/rahman-coaching. It takes about two minutes." },
  { title: "Add batches and students", body: "Create classes, add students, then invite them by email or send the link on WhatsApp." },
  { title: "Run your week", body: "Take the register in class, set timed exams, mark them and publish results when you're ready." },
] as const;

const FEATURES = [
  { Icon: CalendarCheck, title: "Attendance register", body: "Present, late, absent or excused in a few taps, with each student's percentage worked out for you." },
  { Icon: ClipboardList, title: "Online exams", body: "Multiple choice and written questions, a countdown for every student, and answers that save as they type." },
  { Icon: BarChart3, title: "Marks and results", body: "Choice questions mark themselves. Written answers get your marks and feedback before anything is published." },
  { Icon: Bell, title: "Notifications", body: "Students hear about new exams and results in the portal, and by email if you switch it on." },
  { Icon: Users, title: "Student records", body: "IDs, guardians, classes and history in one place. Archive students without losing anything." },
  { Icon: Lock, title: "Private by design", body: "Each portal is sealed off. Students see their own records, and only results you've published." },
] as const;

export default async function Home() {
  const t = await getT();
  const user = await getCurrentUser();
  const primaryHref = user ? "/portals" : "/signin?callbackUrl=/onboarding";
  return (
    <>
      <SiteHeader inset />
      <main className="flex-1">
        {/* Hero: an exercise-book page */}
        <section className="relative isolate overflow-hidden border-b border-slate-200">
          <StudyBackdrop />
          <div className="mx-auto grid max-w-6xl items-center gap-16 px-6 pt-16 pb-24 sm:pl-24 lg:grid-cols-[1.1fr_1fr] lg:pt-24 lg:pb-32">
            <div>
              <h1 className="max-w-[16ch] text-[2.6rem] leading-[1.05] font-bold text-slate-900 sm:text-6xl">{t("Take the register, set the test, publish the marks.")}</h1>
              <p className="mt-6 max-w-[52ch] text-lg leading-relaxed text-slate-600">{t("Give your coaching centre its own portal. Students sign in to see their classes, sit timed exams and check their results. You stay in charge of every record.")}</p>
              <div className="mt-9 flex flex-wrap gap-3">
                <Link href={primaryHref} className="btn-primary btn-lg">
                  <UserPlus />
                  {user ? t("Go to my portals") : t("Create your portal")}
                </Link>
                {!user && (
                  <Link href="/signin" className="btn-secondary btn-lg">{t("Sign in")}</Link>
                )}
              </div>
              <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-600">
                <li className="flex items-center gap-2"><Smartphone size={16} className="text-brand-ink" />{t("Works on any phone")}</li>
                <li className="flex items-center gap-2"><Lock size={16} className="text-brand-ink" />{t("Each portal is private")}</li>
              </ul>
            </div>
            <div className="pb-6 lg:pb-0">
              <RegisterPreview />
            </div>
          </div>
        </section>

        {/* How it works: a real sequence, so it is numbered */}
        <section className="bg-surface">
          <div className="mx-auto max-w-6xl px-6 py-20 sm:pl-24">
            <h2 className="text-3xl font-bold text-slate-900">{t("Set up in an afternoon")}</h2>
            <ol className="mt-10 grid gap-10 md:grid-cols-3">
              {STEPS.map((s, i) => (
                <li key={s.title} className="relative">
                  <span className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-brand-600 font-[family-name:var(--font-display)] text-lg font-bold text-brand-ink">
                    {i + 1}
                  </span>
                  <h3 className="mt-4 text-lg font-semibold text-slate-900">{t(s.title)}</h3>
                  <p className="mt-2 max-w-[38ch] text-slate-600">{t(s.body)}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* What's inside */}
        <section className="border-t border-slate-200 bg-paper">
          <div className="mx-auto max-w-6xl px-6 py-20 sm:pl-24">
            <h2 className="max-w-[24ch] text-3xl font-bold text-slate-900">{t("Everything a tuition batch needs, nothing it doesn't")}</h2>
            <dl className="mt-12 grid gap-x-12 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map(({ Icon, title, body }) => (
                <div key={title} className="border-t-2 border-rule pt-5">
                  <dt className="flex items-center gap-3 font-[family-name:var(--font-display)] text-lg font-semibold text-slate-900">
                    <Icon size={20} strokeWidth={1.75} className="text-brand-ink" />
                    {title}
                  </dt>
                  <dd className="mt-2 text-slate-600">{body}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {/* Closing call to action on ink-blue ruled paper */}
        <section className="relative overflow-hidden bg-brand-700 text-white">
          <div aria-hidden className="absolute inset-0 opacity-25" style={{ backgroundImage: "repeating-linear-gradient(to bottom, transparent 0 31px, rgba(255,255,255,0.35) 31px 32px)" }} />
          <div className="relative mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-6 px-6 py-16 sm:pl-24">
            <div>
              <h2 className="text-3xl font-bold">{t("Open your portal today")}</h2>
              <p className="mt-2 text-brand-100">{t("Free while we're in trial. Your students can join the same day.")}</p>
            </div>
            <Link href={primaryHref} className="btn btn-lg bg-white text-brand-600 shadow-sm hover:bg-white/90 focus-visible:outline-white">
              <UserPlus />
              {user ? t("Go to my portals") : t("Create your portal")}
            </Link>
          </div>
        </section>
      </main>
      <SiteFooter inset />
    </>
  );
}
