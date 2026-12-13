import { PageHeader, formatDate } from "@/components/ui";
import { requireTenant } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { STUDENT_FIELD_LABELS } from "@/lib/validation/academic";
import { getMyTeacherProfile } from "@/server/services/profiles";
import { getMyStudentProfile } from "@/server/services/students";
import { signOutEverywhereAction, updateMyProfileAction } from "./actions";
import { SubmitButton } from "@/components/submit-button";
import { ProfileForm } from "./profile-form";
import { getT } from "@/lib/i18n/server";

export const metadata = { title: "My profile" };

export default async function ProfilePage(props: PageProps<"/p/[slug]/profile">) {
  const t = await getT();
  const { slug } = await props.params;
  const ctx = await requireTenant(slug);
  const action = updateMyProfileAction.bind(null, slug);

  if (ctx.membership.role === "STUDENT") {
    const { profile: p, editableFields } = await getMyStudentProfile(db, ctx);
    const readOnly: [string, string][] = [
      ["Name", p.fullName],
      ["Student ID", p.studentCode],
      ["Email", p.email ?? "—"],
      ["Date of birth", formatDate(p.dateOfBirth)],
      ["Joined", formatDate(p.joinedOn)],
      ...(["phone", "guardianName", "guardianPhone", "address"] as const)
        .filter((f) => !editableFields.includes(f))
        .map((f): [string, string] => [STUDENT_FIELD_LABELS[f], p[f] ?? "—"]),
    ];
    return (
      <div className="max-w-2xl space-y-6">
        <PageHeader title={t("My profile")} description={t("Your details at {name}.", { name: ctx.tenant.name })} />
        <section className="card">
          <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
            {readOnly.map(([k, v]) => <div key={k}><dt className="text-slate-500">{k}</dt><dd className="mt-0.5">{v}</dd></div>)}
          </dl>
          <p className="mt-4 text-xs text-slate-500">{t("To change these, ask your teacher.")}</p>
        </section>
        {editableFields.length > 0 && (
          <section className="card">
            <h2 className="mb-4 font-medium">{t("Details you can update")}</h2>
            <ProfileForm
              action={action}
              fields={editableFields.map((f) => ({ name: f, label: STUDENT_FIELD_LABELS[f], type: f.toLowerCase().includes("phone") ? "tel" : "text" }))}
              initial={Object.fromEntries(editableFields.map((f) => [f, p[f] ?? ""]))}
            />
          </section>
        )}
        <SecurityCard slug={slug} />
      </div>
    );
  }

  const teacher = await getMyTeacherProfile(db, ctx);
  return (
    <div className="max-w-2xl space-y-6">
      <PageHeader title={t("My profile")} description={t("How students see you in this portal.")} />
      <section className="card">
        <ProfileForm
          action={action}
          fields={[
            { name: "displayName", label: "Display name", maxLength: 80 },
            { name: "phone", label: "Phone", type: "tel", maxLength: 30 },
            { name: "bio", label: "Short bio", type: "textarea", maxLength: 500 },
          ]}
          initial={{ displayName: teacher.displayName, phone: teacher.phone ?? "", bio: teacher.bio ?? "" }}
        />
      </section>
      <section className="card text-sm">
        <h2 className="font-medium">{t("Classes you teach")}</h2>
        <p className="mt-2 text-slate-600">{teacher.classes.map((c) => c.class.name).join(", ") || "None yet."}</p>
      </section>
      <SecurityCard slug={slug} />
    </div>
  );
}

async function SecurityCard({ slug }: { slug: string }) {
  const t = await getT();
  return (
    <section className="card space-y-3">
      <h2 className="font-medium">{t("Security")}</h2>
      <p className="text-sm text-slate-600">{t("Lost a phone or used a shared computer? Sign out of TuitionHub on every device, including this one.")}</p>
      <form action={signOutEverywhereAction.bind(null, slug)}>
        <SubmitButton className="btn-danger" pendingText={t("Signing out…")}>{t("Sign out of all devices")}</SubmitButton>
      </form>
    </section>
  );
}
