import "server-only";
import { createTransport } from "nodemailer";

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

/** Shown once on the check-email page when the configured mailbox cannot deliver. */
export const SIGN_IN_LINK_COOKIE = "tuition_signin_link";

/** Ethereal accepts messages and never delivers them. A real SMTP host does. */
export function mailboxDelivers(server = process.env.EMAIL_SERVER): boolean {
  if (!server) return false;
  try {
    const host = new URL(server).hostname.toLowerCase();
    return host !== "smtp.ethereal.email" && !host.endsWith(".ethereal.email");
  } catch {
    return true;
  }
}

/** AgentMail sends through its API. The inbox address is the From address. */
export function agentMailReady(): boolean {
  return Boolean(process.env.AGENTMAIL_API_KEY && process.env.AGENTMAIL_INBOX);
}

/** True when some mail transport is configured, including one that cannot deliver. */
export function mailConfigured(): boolean {
  return agentMailReady() || Boolean(process.env.EMAIL_SERVER);
}

async function sendViaAgentMail(message: MailMessage): Promise<void> {
  const inbox = process.env.AGENTMAIL_INBOX?.trim();
  const apiKey = process.env.AGENTMAIL_API_KEY;
  if (!inbox || !apiKey) throw new Error("AgentMail is not configured");
  const res = await fetch(`https://api.agentmail.to/v0/inboxes/${encodeURIComponent(inbox)}/messages/send`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      to: message.to,
      subject: message.subject,
      text: message.text,
      html: message.html,
    }),
  });
  if (res.ok) return;
  let detail = "";
  try {
    const data = (await res.json()) as { code?: string; message?: string };
    detail = [data.code, data.message].filter(Boolean).join(": ").slice(0, 200);
  } catch {
    detail = "";
  }
  throw new Error(`AgentMail send failed (${res.status}${detail ? `: ${detail}` : ""})`);
}

/**
 * Send a transactional email. Returns false (instead of throwing) when no email
 * server is configured, so callers can fall back to showing a copyable link.
 */
export async function sendMail(message: MailMessage): Promise<boolean> {
  if (agentMailReady()) {
    try {
      await sendViaAgentMail(message);
      return true;
    } catch (err) {
      console.error("sendMail failed", err instanceof Error ? err.message : "send failed");
      return false;
    }
  }
  if (!process.env.EMAIL_SERVER || !mailboxDelivers()) {
    if (process.env.NODE_ENV !== "production") {
      console.info(`\n[dev] Email to ${message.to}: ${message.subject}\n${message.text}\n`);
    }
    return false;
  }
  try {
    await createTransport(process.env.EMAIL_SERVER).sendMail({
      from: process.env.EMAIL_FROM || "TuitionHub <no-reply@localhost>",
      ...message,
    });
    return true;
  } catch (err) {
    console.error("sendMail failed", err instanceof Error ? err.message : "send failed");
    return false;
  }
}

export const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
