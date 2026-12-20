import NextAuth, { type NextAuthConfig } from "next-auth";
import type { Adapter } from "next-auth/adapters";
import Google from "next-auth/providers/google";
import Nodemailer from "next-auth/providers/nodemailer";
import { PrismaAdapter } from "@auth/prisma-adapter";
import { cookies } from "next/headers";
import { createTransport } from "nodemailer";
import { db } from "@/lib/db";
import { hasPlatformAdminAccess, isAllowlistedAdmin } from "@/server/services/platform-admin";
import { agentMailReady, mailboxDelivers, sendMail, SIGN_IN_LINK_COOKIE } from "@/server/mailer";

declare module "next-auth" {
  interface Session {
    user: { id: string; isPlatformAdmin: boolean; isActive: boolean } & import("next-auth").DefaultSession["user"];
  }
  interface User {
    isPlatformAdmin?: boolean;
    isActive?: boolean;
  }
}

const providers: NextAuthConfig["providers"] = [];

if (process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET) {
  providers.push(
    Google({
      // Google verifies email ownership, so linking to an existing user with the same
      // verified address is safe. signIn() below rejects unverified Google emails.
      allowDangerousEmailAccountLinking: true,
    }),
  );
}

// Email magic link: for students without Google, and for local development.
providers.push(
  Nodemailer({
    server: process.env.EMAIL_SERVER || { host: "localhost", port: 25 },
    from: process.env.EMAIL_FROM || "TuitionHub <no-reply@localhost>",
    maxAge: 30 * 60, // links expire after 30 minutes
    async sendVerificationRequest({ identifier, url, provider }) {
      const message = {
        to: identifier,
        subject: "Your TuitionHub sign-in link",
        text: `Sign in to TuitionHub:\n${url}\n\nThis link expires in 30 minutes. If you did not request it, ignore this email.`,
        html: `<p>Sign in to TuitionHub:</p><p><a href="${url}">Sign in</a></p><p>This link expires in 30 minutes. If you did not request it, you can ignore this email.</p>`,
      };
      if (agentMailReady()) {
        const sent = await sendMail(message);
        if (!sent) throw new Error("Could not send the sign-in email");
        return;
      }
      if (!process.env.EMAIL_SERVER) {
        if (process.env.NODE_ENV === "production") {
          throw new Error("EMAIL_SERVER is not configured");
        }
        console.info(`\n[dev] Magic sign-in link for ${identifier}:\n${url}\n`);
        return;
      }
      if (!mailboxDelivers()) {
        const jar = await cookies();
        jar.set(SIGN_IN_LINK_COOKIE, url, {
          httpOnly: true,
          secure: process.env.NODE_ENV === "production",
          sameSite: "lax",
          path: "/signin",
          maxAge: 60 * 10,
        });
        return;
      }
      const transport = createTransport(provider.server);
      await transport.sendMail({ ...message, from: provider.from });
    },
  }),
);

export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter: PrismaAdapter(db) as Adapter,
  // Database sessions so sessions can be revoked server-side.
  session: { strategy: "database", maxAge: 14 * 24 * 60 * 60, updateAge: 24 * 60 * 60 },
  providers,
  pages: {
    signIn: "/signin",
    verifyRequest: "/signin/check-email",
    error: "/signin",
  },
  callbacks: {
    async signIn({ user, account, profile }) {
      if (account?.provider === "google" && profile?.email_verified !== true) return false;
      if (user.isActive === false) return false;
      return true;
    },
    async session({ session, user }) {
      session.user.id = user.id;
      // Checked on every request, so de-listing an admin takes effect without waiting for sign-out.
      session.user.isPlatformAdmin = hasPlatformAdminAccess(user);
      session.user.isActive = user.isActive !== false;
      return session;
    },
  },
  events: {
    async signIn({ user }) {
      // Keep the stored flag in step with the allowlist: grant when listed, clear when not.
      const listed = isAllowlistedAdmin(user.email);
      if (user.id && Boolean(user.isPlatformAdmin) !== listed) {
        await db.user.update({ where: { id: user.id }, data: { isPlatformAdmin: listed } });
      }
    },
  },
  trustHost: true,
});

export const googleEnabled = Boolean(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET);
