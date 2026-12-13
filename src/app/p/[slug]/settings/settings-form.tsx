"use client";

import { useActionState } from "react";
import { Field } from "@/components/field";
import { SubmitButton } from "@/components/submit-button";
import { COUNTRIES, LANGUAGES, TIME_ZONES } from "@/lib/forms/options";
import type { FormState } from "@/lib/forms/action-state";
import { useT } from "@/lib/i18n/client";

export function SettingsForm({
  initial,
  action,
}: {
  initial: Record<string, string>;
  action: (prev: FormState, fd: FormData) => Promise<FormState>;
}) {
  const t = useT();
  const [state, formAction] = useActionState(action, {});
  const v = { ...initial, ...(state.values ?? {}) };
  const fe = state.fieldErrors ?? {};

  return (
    <form action={formAction} className="mt-8 space-y-6" noValidate>
      {state.formError && <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{t(state.formError)}</p>}
      {state.success && <p role="status" className="rounded-lg bg-green-50 px-4 py-3 text-sm text-green-800">{t(state.success)}</p>}

      <section className="card space-y-5">
        <h2 className="font-medium">{t("General")}</h2>
        <Field label={t("Portal name")} name="name" errors={fe.name}>
          <input id="name" name="name" className="input" defaultValue={v.name} required maxLength={80} aria-invalid={Boolean(fe.name)} />
        </Field>
        <Field label={t("Description")} name="description" errors={fe.description}>
          <textarea id="description" name="description" rows={2} className="input" defaultValue={v.description} maxLength={500} />
        </Field>
      </section>

      <section className="card space-y-5">
        <h2 className="font-medium">{t("Branding")}</h2>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label={t("Brand colour")} name="brandColor" errors={fe.brandColor} hint={t("Hex colour, e.g. #0f766e. Very light colours are used only where text stays readable.")}>
            <input id="brandColor" name="brandColor" className="input" defaultValue={v.brandColor} placeholder="#2554e6" aria-invalid={Boolean(fe.brandColor)} />
          </Field>
          <Field label={t("Logo image link")} name="logoUrl" errors={fe.logoUrl} hint={t("An https:// link to a square image. Uploads come later.")}>
            <input id="logoUrl" name="logoUrl" type="url" className="input" defaultValue={v.logoUrl} aria-invalid={Boolean(fe.logoUrl)} />
          </Field>
        </div>
      </section>

      <section className="card space-y-5">
        <h2 className="font-medium">{t("Contact")}</h2>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label={t("Contact email")} name="contactEmail" errors={fe.contactEmail}>
            <input id="contactEmail" name="contactEmail" type="email" className="input" defaultValue={v.contactEmail} aria-invalid={Boolean(fe.contactEmail)} />
          </Field>
          <Field label={t("Contact phone")} name="contactPhone" errors={fe.contactPhone}>
            <input id="contactPhone" name="contactPhone" className="input" defaultValue={v.contactPhone} />
          </Field>
        </div>
        <Field label={t("Address")} name="address" errors={fe.address}>
          <input id="address" name="address" className="input" defaultValue={v.address} />
        </Field>
      </section>

      <section className="card space-y-5">
        <h2 className="font-medium">{t("Region")}</h2>
        <div className="grid gap-5 sm:grid-cols-3">
          <Field label={t("Country")} name="country" errors={fe.country}>
            <select id="country" name="country" className="input" defaultValue={v.country}>
              {COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
            </select>
          </Field>
          <Field label={t("Time zone")} name="timeZone" errors={fe.timeZone}>
            <select id="timeZone" name="timeZone" className="input" defaultValue={v.timeZone}>
              {TIME_ZONES.map((tz) => <option key={tz} value={tz}>{tz}</option>)}
            </select>
          </Field>
          <Field label={t("Language")} name="language" errors={fe.language}>
            <select id="language" name="language" className="input" defaultValue={v.language}>
              {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}
            </select>
          </Field>
        </div>
      </section>

      <SubmitButton pendingText={t("Saving…")}>{t("Save settings")}</SubmitButton>
    </form>
  );
}
