/**
 * The emails Supabase sends for accounts: confirming a new account's email
 * address, resetting a password, and confirming a new address for an account. Supabase sends these itself, through
 * Resend's SMTP server, so they don't go through src/lib/mailer.ts.
 *
 * Supabase puts in the link when it sends each email. `npm run auth-emails`
 * writes these templates to supabase/templates/, with Supabase's placeholder
 * where the link goes. The local Supabase stack reads those files (see
 * supabase/config.toml). Production needs them pasted into its dashboard: see
 * "Account emails" in CLAUDE.md.
 *
 * The keys of AUTH_EMAILS are Supabase's names for the templates.
 *
 * Node runs this file directly to write the files. So it may only import
 * files that have no imports of their own, by their full name ("./x.ts").
 */

import { EMAIL_SMALL_STYLE, emailButton, emailLayout } from "./email-font.ts";

/** Supabase replaces this with the email's link when it sends it. */
export const SUPABASE_LINK = "{{ .ConfirmationURL }}";

/** Supabase replaces these with the account's addresses when it sends an email. */
export const SUPABASE_EMAIL = "{{ .Email }}";
export const SUPABASE_NEW_EMAIL = "{{ .NewEmail }}";
export const SUPABASE_OLD_EMAIL = "{{ .OldEmail }}";

/** Where to write when an account was changed by someone else. */
const CONTACT_EMAIL = "contact@regibee.com";

// The links last as long as otp_expiry in supabase/config.toml, which is
// 3600 seconds both locally and on production.
const LINK_LIFETIME = "1 hour";

// Notices get no link from Supabase, so theirs is the live site's, even when
// the local stack sends one in tests.
const PRODUCTION_SITE = "https://regibee.com";

function copyLink(link: string): string {
  return `<p style="${EMAIL_SMALL_STYLE}margin:16px 0 0;">This link works for ${LINK_LIFETIME}. If the button doesn't work, copy this link into your browser:<br /><span style="word-break:break-all;">${link}</span></p>`;
}

export interface AuthEmail {
  subject: string;
  html: (link: string, addresses?: { from: string; to: string }) => string;
}

export const AUTH_EMAILS = {
  confirmation: {
    subject: "Confirm your Regibee account",
    html: (link) =>
      emailLayout({
        preheader: "One click to finish making your account.",
        heading: "Confirm your email address",
        body: [
          `<p style="margin:0;">Thanks for signing up for Regibee. Confirm your email address to finish making your account.</p>`,
          emailButton(link, "Confirm email address"),
          copyLink(link),
        ].join("\n"),
        footer: "If you didn't sign up for Regibee, you can ignore this email.",
      }),
  },
  recovery: {
    subject: "Reset your Regibee password",
    html: (link) =>
      emailLayout({
        preheader: "Choose a new password. The link works for 1 hour.",
        heading: "Reset your password",
        body: [
          `<p style="margin:0;">We got a request to reset the password for your Regibee account. Choose a new password with the button below.</p>`,
          emailButton(link, "Choose a new password"),
          copyLink(link),
        ].join("\n"),
        footer: "If you didn't ask to reset your password, you can ignore this email. Your password won't change.",
      }),
  },
  // Goes to the new address when someone changes their account's email
  // (src/components/email-change-form.tsx). It names both addresses, so it
  // also reads right at the old address if "Secure email change" is ever
  // turned on in Supabase, which sends this to both.
  email_change: {
    subject: "Confirm your new email address for Regibee",
    html: (link, addresses = { from: SUPABASE_EMAIL, to: SUPABASE_NEW_EMAIL }) =>
      emailLayout({
        preheader: "One click to change your account's email address.",
        heading: "Confirm your new email address",
        body: [
          `<p style="margin:0;">Someone asked to change a Regibee account's email address from ${addresses.from} to ${addresses.to}. If that was you, confirm the change.</p>`,
          emailButton(link, "Change email address"),
          copyLink(link),
        ].join("\n"),
        footer: "If you didn't ask for this, you can ignore this email. The account's email address won't change.",
      }),
  },
} satisfies Record<string, AuthEmail>;

export type AuthEmailName = keyof typeof AUTH_EMAILS;

/**
 * Notices Supabase sends after something changed on an account. They carry no
 * link of Supabase's. The keys are Supabase's names for them, under
 * [auth.email.notification] in supabase/config.toml, and each file is
 * <key>_notification.html.
 */
export const AUTH_NOTIFICATIONS = {
  password_changed: {
    subject: "Your Regibee password was changed",
    html: () =>
      emailLayout({
        preheader: "If this wasn't you, reset your password now.",
        heading: "Your password was changed",
        body: [
          `<p style="margin:0;">The password for your Regibee account was just changed. If you did this, there's nothing else to do.</p>`,
          `<p>If you didn't, someone else may have your password. Reset it now.</p>`,
          emailButton(`${PRODUCTION_SITE}/forgot-password`, "Reset your password"),
        ].join("\n"),
        footer: "You're getting this because the password changed on your Regibee account.",
      }),
  },
  // Goes to the old address once the new one is confirmed.
  email_changed: {
    subject: "Your Regibee email address was changed",
    html: (addresses = { from: SUPABASE_OLD_EMAIL, to: SUPABASE_EMAIL }) =>
      emailLayout({
        preheader: "If this wasn't you, write to us.",
        heading: "Your email address was changed",
        body: [
          `<p style="margin:0;">The email address on your Regibee account was changed from ${addresses.from} to ${addresses.to}. You now sign in with the new address, and Regibee's emails go there.</p>`,
          `<p>If you didn't do this, write to <a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a> from this address.</p>`,
        ].join("\n"),
        footer: "You're getting this because this was the email address on a Regibee account.",
      }),
  },
} satisfies Record<string, { subject: string; html: (addresses?: { from: string; to: string }) => string }>;

export type AuthNotificationName = keyof typeof AUTH_NOTIFICATIONS;
