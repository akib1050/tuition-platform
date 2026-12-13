import { SiteHeader } from "@/components/site-header";
import { requireUser } from "@/lib/auth/guards";
import { OnboardingForm } from "./onboarding-form";
import { StudyBackdrop } from "@/components/study-backdrop";
import { getT } from "@/lib/i18n/server";

export const metadata = { title: "Create your portal" };

export default async function OnboardingPage() {
  const t = await getT();
  const user = await requireUser("/onboarding");
  return (
    <>
      <SiteHeader />
      <main className="relative isolate w-full flex-1 overflow-hidden">
        <StudyBackdrop variant="quiet" margin={false} />
        <div className="mx-auto w-full max-w-2xl px-4 py-10">
        <h1 className="text-2xl font-semibold">{t("Create your tuition portal")}</h1>
        <p className="mt-1 text-sm text-slate-600">{t("This takes about two minutes. You can change most of it later in Settings.")}</p>
        <OnboardingForm defaults={{ ownerDisplayName: user.name ?? "", contactEmail: user.email ?? "" }} />
        </div>
      </main>
    </>
  );
}
