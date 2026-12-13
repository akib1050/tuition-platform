import "server-only";
import { createTransport } from "nodemailer";

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

/**
 * Send a transactional email. Returns false (instead of throwing) when no email
 * server is configured, so callers can fall back to showing a copyable link.
 */
export async function sendMail(message: MailMessage): Promise<boolean> {
  if (!process.env.EMAIL_SERVER) {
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
    console.error("sendMail failed", err);
    return false;
  }
}

export const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
