/** Calendar-date helpers. "Dates" are YYYY-MM-DD strings in the tenant's time zone, stored as SQL DATE (UTC midnight). */

export const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function todayIn(timeZone: string, now = new Date()): string {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export function isValidIsoDate(s: string) {
  if (!ISO_DATE.test(s)) return false;
  const d = new Date(`${s}T00:00:00.000Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

export const dateToDb = (s: string) => new Date(`${s}T00:00:00.000Z`);
export const dbToDate = (d: Date) => d.toISOString().slice(0, 10);

export function addDays(s: string, days: number) {
  const d = dateToDb(s);
  d.setUTCDate(d.getUTCDate() + days);
  return dbToDate(d);
}

export function formatIsoDate(s: string, opts: Intl.DateTimeFormatOptions = { dateStyle: "medium" }) {
  return new Intl.DateTimeFormat("en-GB", { ...opts, timeZone: "UTC" }).format(dateToDb(s));
}

// ───────────── Date-times in a tenant time zone ─────────────
// Exam times are entered as wall-clock "YYYY-MM-DDTHH:mm" in the portal's time zone and stored in UTC.

export const LOCAL_DATETIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

function wallClockParts(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit",
  }).formatToParts(date);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  return { y: get("year"), m: get("month"), d: get("day"), h: get("hour"), mi: get("minute"), s: get("second") };
}

/** Milliseconds the zone is ahead of UTC at that instant. */
function zoneOffsetMs(date: Date, timeZone: string) {
  const p = wallClockParts(date, timeZone);
  return Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi, p.s) - Math.floor(date.getTime() / 1000) * 1000;
}

/** "2026-12-14T10:00" in Asia/Dhaka → 2026-12-14T04:00:00Z. Returns null for malformed input. */
export function zonedLocalToUtc(local: string, timeZone: string): Date | null {
  if (!LOCAL_DATETIME.test(local)) return null;
  const [date, time] = local.split("T");
  const [y, m, d] = date.split("-").map(Number);
  const [h, mi] = time.split(":").map(Number);
  const naive = Date.UTC(y, m - 1, d, h, mi);
  if (Number.isNaN(naive) || new Date(naive).getUTCDate() !== d || h > 23 || mi > 59) return null;
  let t = naive - zoneOffsetMs(new Date(naive), timeZone);
  const second = zoneOffsetMs(new Date(t), timeZone);
  t = naive - second; // corrects across DST changes
  return new Date(t);
}

/** UTC instant → "YYYY-MM-DDTHH:mm" wall clock in the zone (for datetime-local inputs). */
export function utcToZonedLocal(date: Date, timeZone: string) {
  const p = wallClockParts(date, timeZone);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${p.y}-${pad(p.m)}-${pad(p.d)}T${pad(p.h)}:${pad(p.mi)}`;
}

export function formatDateTime(date: Date, timeZone: string, opts: Intl.DateTimeFormatOptions = { dateStyle: "medium", timeStyle: "short" }) {
  return new Intl.DateTimeFormat("en-GB", { ...opts, timeZone }).format(date);
}

export function formatDuration(minutes: number) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return [h ? `${h} h` : "", m ? `${m} min` : ""].filter(Boolean).join(" ") || "0 min";
}
