import "server-only";
import { after } from "next/server";
import { appBaseUrl } from "@/lib/app-url";
import { db } from "@/lib/db";
import { escapeHtml, mailConfigured, sendMail } from "./mailer";

/**
 * Email notifications that haven't been emailed yet (best effort, after the request).
 * Only runs when an email server is configured; only recent notifications are sent, so
 * turning email on later doesn't flood people with old messages.
 */
export async function dispatchNotificationEmails(baseUrl: string, now = new Date()) {
  if (!mailConfigured()) return 0;
  const pending = await db.notification.findMany({
    where: { emailedAt: null, createdAt: { gte: new Date(now.getTime() - 60 * 60_000) } },
    take: 100,
    orderBy: { createdAt: "asc" },
    select: { id: true, title: true, body: true, link: true, user: { select: { email: true } }, tenant: { select: { name: true } } },
  });
  let sent = 0;
  for (const n of pending) {
    // Claim the row first so concurrent dispatchers don't double-send.
    const claimed = await db.notification.updateMany({ where: { id: n.id, emailedAt: null }, data: { emailedAt: now } });
    if (claimed.count === 0 || !n.user.email) continue;
    const url = n.link ? `${baseUrl}${n.link}` : baseUrl;
    const ok = await sendMail({
      to: n.user.email,
      subject: `${n.tenant.name}: ${n.title}`,
      text: `${n.title}\n${n.body ?? ""}\n\nOpen TuitionHub: ${url}`,
      html: `<p><strong>${escapeHtml(n.title)}</strong></p>${n.body ? `<p>${escapeHtml(n.body)}</p>` : ""}<p><a href="${url}">Open TuitionHub</a></p>`,
    });
    if (ok) sent++;
  }
  return sent;
}

/** Call from a server action after anything that may create notifications. Sends after the response. */
export async function queueNotificationEmails() {
  if (!mailConfigured()) return;
  const base = await appBaseUrl();
  after(async () => {
    try {
      await dispatchNotificationEmails(base);
    } catch (err) {
      console.error("notification email dispatch failed", err);
    }
  });
}
