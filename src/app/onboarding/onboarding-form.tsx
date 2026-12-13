"use client";

import { useActionState, useEffect, useState } from "react";
import { Field } from "@/components/field";
import { SubmitButton } from "@/components/submit-button";
import { COUNTRIES, LANGUAGES, TIME_ZONES } from "@/lib/forms/options";
import { suggestSlug } from "@/lib/validation/tenant";
import type { FormState } from "@/lib/forms/action-state";
import { createPortalAction } from "./actions";
import { useT } from "@/lib/i18n/client";

type SlugStatus = { state: "idle" | "checking" | "ok" | "bad"; message?: string };

export function OnboardingForm({ defaults }: { defaults: { ownerDisplayName: string; contactEmail: string } }) {
  const t = useT();
  const [state, action] = useActionState<FormState, FormData>(createPortalAction, {});
  const v = state.values ?? {};
  const fe = state.fieldErrors ?? {};

  const [name, setName] = useState(v.name ?? "");
  const [slug, setSlug] = useState(v.slug ?? "");
  const [slugTouched, setSlugTouched] = useState(Boolean(v.slug));
  const [country, setCountry] = useState(v.country ?? "BD");
  const [timeZone, setTimeZone] = useState(v.timeZone ?? "Asia/Dhaka");
  const [slugStatus, setSlugStatus] = useState<SlugStatus>({ state: "idle" });

  const effectiveSlug = slugTouched ? slug : suggestSlug(name);

  useEffect(() => {
    if (!effectiveSlug) return;
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setSlugStatus({ state: "checking" });
      try {
        const res = await fetch(`/api/slug-available?slug=${encodeURIComponent(effectiveSlug)}`, { signal: ctrl.signal });
        const data = (await res.json()) as { available: boolean; reason?: string };
        setSlugStatus(data.available ? { state: "ok", message: "Available" } : { state: "bad", message: data.reason });
      } catch {
        /* aborted or offline: server re-validates on submit */
      }
    }, 350);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [effectiveSlug]);

  const slugErrors = fe.slug ?? (slugStatus.state === "bad" && slugStatus.message ? [slugStatus.message] : undefined);

  return (
    <form action={action} className="mt-8 space-y-8" noValidate>
      {state.formError && (
        <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          {t(state.formError)}
        </p>
      )}

      <section className="card space-y-5">
        <h2 className="font-medium">{t("Your portal")}</h2>
        <Field label={t("Portal or institute name")} name="name" errors={fe.name}>
          <input id="name" name="name" className="input" required maxLength={80} value={name}
            onChange={(e) => setName(e.target.value)} placeholder={t("e.g. Rahman Science Coaching")}
            aria-invalid={Boolean(fe.name)} />
        </Field>
        <Field label={t("Portal address")} name="slug" errors={slugErrors}
          hint={slugStatus.state === "ok" ? t("✓ Available") : slugStatus.state === "checking" ? t("Checking…") : t("Lowercase letters, numbers and hyphens. This can't be changed later.")}>
          <div className="flex items-stretch overflow-hidden rounded-lg border border-slate-300 bg-surface focus-within:border-brand-500 focus-within:ring-2 focus-within:ring-brand-100">
            <span className="flex items-center bg-slate-50 px-3 text-sm text-slate-500">/p/</span>
            <input id="slug" name="slug" required maxLength={40} value={effectiveSlug}
              onChange={(e) => { setSlugTouched(true); setSlug(e.target.value.toLowerCase()); }}
              className="w-full px-3 py-2 text-sm outline-none" aria-invalid={Boolean(slugErrors)}
              aria-describedby="slug-hint slug-error" />
          </div>
        </Field>
        <Field label={t("Short description (optional)")} name="description" errors={fe.description}>
          <textarea id="description" name="description" rows={2} maxLength={500} className="input"
            defaultValue={v.description} placeholder={t("Physics & Maths for SSC and HSC students")} />
        </Field>
      </section>

      <section className="card space-y-5">
        <h2 className="font-medium">{t("About you")}</h2>
        <Field label={t("Your name, as students will see it")} name="ownerDisplayName" errors={fe.ownerDisplayName}>
          <input id="ownerDisplayName" name="ownerDisplayName" className="input" required maxLength={80}
            defaultValue={v.ownerDisplayName ?? defaults.ownerDisplayName} aria-invalid={Boolean(fe.ownerDisplayName)} />
        </Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label={t("Contact email (optional)")} name="contactEmail" errors={fe.contactEmail}>
            <input id="contactEmail" name="contactEmail" type="email" className="input"
              defaultValue={v.contactEmail ?? defaults.contactEmail} aria-invalid={Boolean(fe.contactEmail)} />
          </Field>
          <Field label={t("Contact phone (optional)")} name="contactPhone" errors={fe.contactPhone}>
            <input id="contactPhone" name="contactPhone" type="tel" className="input" defaultValue={v.contactPhone}
              placeholder={t("+880 1XXX-XXXXXX")} />
          </Field>
        </div>
        <Field label={t("Address (optional)")} name="address" errors={fe.address}>
          <input id="address" name="address" className="input" maxLength={300} defaultValue={v.address} />
        </Field>
      </section>

      <section className="card space-y-5">
        <h2 className="font-medium">{t("Region")}</h2>
        <div className="grid gap-5 sm:grid-cols-3">
          <Field label={t("Country")} name="country" errors={fe.country}>
            <select id="country" name="country" className="input" value={country}
              onChange={(e) => {
                setCountry(e.target.value);
                const tz = COUNTRIES.find((c) => c.code === e.target.value)?.timeZone;
                if (tz) setTimeZone(tz);
              }}>
              {COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
            </select>
          </Field>
          <Field label={t("Time zone")} name="timeZone" errors={fe.timeZone}>
            <select id="timeZone" name="timeZone" className="input" value={timeZone} onChange={(e) => setTimeZone(e.target.value)}>
              {TIME_ZONES.map((tz) => <option key={tz} value={tz}>{tz}</option>)}
            </select>
          </Field>
          <Field label={t("Language")} name="language" errors={fe.language}>
            <select id="language" name="language" className="input" defaultValue={v.language ?? "en"}>
              {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}
            </select>
          </Field>
        </div>
      </section>

      <div className="space-y-4">
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" name="acceptTerms" className="mt-0.5 h-4 w-4 rounded border-slate-300"
            defaultChecked={v.acceptTerms === "on"} aria-invalid={Boolean(fe.acceptTerms)} />
          <span>{t("I agree to the TuitionHub")}{" "}<a href="/terms" target="_blank" className="text-brand-ink underline">{t("Terms of Service")}</a>{" "}{t("and")}{" "}
            <a href="/privacy" target="_blank" className="text-brand-ink underline">{t("Privacy Policy")}</a>{t(", and I'm responsible for the student data I add to my portal (including parental consent where required).")}</span>
        </label>
        {fe.acceptTerms && <p role="alert" className="text-xs text-red-600">{t(fe.acceptTerms[0])}</p>}
        <SubmitButton className="btn-primary btn-lg" pendingText={t("Creating your portal…")}>{t("Create portal")}</SubmitButton>
      </div>
    </form>
  );
}
