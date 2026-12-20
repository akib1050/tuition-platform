import { requireTenantRole } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { getStudentEditableFields, getTenantSettings } from "@/server/services/tenants";
import { STUDENT_FIELD_LABELS, STUDENT_SELF_EDITABLE } from "@/lib/validation/academic";
import { StudentFieldsForm } from "./student-fields-form";
import { Download } from "lucide-react";
import { SettingsForm } from "./settings-form";
import { updateJoinSettingsAction, updateSettingsAction, updateStudentFieldsAction } from "./actions";
import { JoinSettingsForm } from "./join-settings-form";
import { getJoinSettings } from "@/server/services/join-requests";
import { appBaseUrl } from "@/lib/app-url";
import { getT } from "@/lib/i18n/server";

export const metadata = { title: "Portal settings" };

export default async function SettingsPage(props: PageProps<"/p/[slug]/settings">) {
  const t = await getT();
  const { slug } = await props.params;
  const ctx = await requireTenantRole(slug, "OWNER");
  const [s, studentFields, join, baseUrl] = await Promise.all([
    getTenantSettings(db, ctx), getStudentEditableFields(db, ctx), getJoinSettings(db, ctx), appBaseUrl(),
  ]);
  const initial = Object.fromEntries(
    Object.entries({ ...s, createdAt: undefined }).map(([k, v]) => [k, v == null ? "" : String(v)]),
  );
  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl font-semibold">{t("Portal settings")}</h1>
      <p className="mt-1 text-sm text-slate-600">{t("Portal address:")}{" "}<code className="rounded bg-slate-100 px-1.5 py-0.5">/p/{s.slug}</code>{" "}{t("(permanent)")}</p>
      <SettingsForm initial={initial} action={updateSettingsAction.bind(null, slug)} />
      <StudentFieldsForm
        action={updateStudentFieldsAction.bind(null, slug)}
        options={STUDENT_SELF_EDITABLE.map((f) => ({ value: f, label: STUDENT_FIELD_LABELS[f] }))}
        selected={studentFields}
      />
      <JoinSettingsForm
        action={updateJoinSettingsAction.bind(null, slug)}
        allowed={join.allowJoinRequests}
        joinLink={`${baseUrl}/join/${s.slug}`}
      />
      <section className="card mt-6 space-y-3">
        <h2 className="font-medium">{t("Your data")}</h2>
        <p className="text-sm text-slate-600">{t("Download everything in this portal (students, classes, attendance, exams, answers and results) as one JSON file. It's a full backup you own.")}</p>
        <a href={`/p/${slug}/export`} className="btn-secondary" download><Download />{t("Export all data")}</a>
        <p className="text-xs text-slate-500">{t("To delete this portal permanently, contact support from the owner's email address.")}</p>
      </section>
    </div>
  );
}
