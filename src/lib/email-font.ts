// The font, the layout and the small building blocks every email uses.
//
// Mail apps often drop <style> blocks and web fonts, so everything here uses
// inline styles. An email that sets no font is shown in a serif font (Times)
// by mail apps that have no default of their own, so the font goes on a div
// around the whole email, and again on each table cell, since some mail apps
// don't pass it into tables.
//
// Emails stay light in dark mode (see "Dark mode" in CLAUDE.md), so the
// colors here are fixed.
//
// Keep this file free of imports: Node runs it directly for the account
// emails (src/lib/auth-email-templates.ts).

/** Fonts each device already has. No web font, since mail apps rarely load one. */
export const EMAIL_FONT_FAMILY = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif";

/** Puts an email's HTML in a div that sets the font. emailLayout does this for every template. */
export function withEmailFont(html: string): string {
  return `<div style="font-family:${EMAIL_FONT_FAMILY};">${html}</div>`;
}

/** Brand teal: buttons, links and the wordmark. */
export const EMAIL_BRAND = "#004659";
/** Body text. */
export const EMAIL_TEXT = "#181d27";
/**
 * Fine print and secondary text. 7.5:1 on white, so it passes WCAG AA at
 * 13px. The old #888 was 3.5:1, and #999 was 2.8:1.
 */
export const EMAIL_MUTED = "#535862";
/** The tint behind the card, and inside info boxes. */
export const EMAIL_TINT = "#F0FAFC";

/**
 * The colors of an email. Every email has Regibee's, except an invitation,
 * which has its event's (eventEmailColors in src/lib/event-email-colors.ts).
 */
export interface EmailColors {
  /** Links and the wordmark, on white and on the tint. */
  link: string;
  button: string;
  /** The button's words. */
  onButton: string;
  /** A line around the button, when it's too pale to stand out on white. */
  buttonBorder?: string | null;
  /** Behind the card, and inside info boxes. */
  tint: string;
  /** The line around the card. */
  border: string;
}

export const EMAIL_COLORS: EmailColors = {
  link: EMAIL_BRAND,
  button: EMAIL_BRAND,
  onButton: "#ffffff",
  tint: EMAIL_TINT,
  border: "#D5E9EE",
};

/** A shaded box for facts, like an event's date and place. */
export function emailBoxStyle(colors: EmailColors = EMAIL_COLORS): string {
  return `background:${colors.tint};border-radius:12px;padding:14px 16px;line-height:1.6;margin:16px 0;`;
}
export const EMAIL_BOX_STYLE = emailBoxStyle();
/** Small secondary text inside the card. */
export const EMAIL_SMALL_STYLE = `color:${EMAIL_MUTED};font-size:13px;`;

// Every value that goes into an email is escaped: guests type names, messages
// and suggestions on a public page, and owners and managers set titles, names,
// addresses and links. Without this, anyone with a list's link could put their
// own links or images into an email sent from Regibee. Links are escaped too,
// because they go inside an href="" attribute.
export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  );
}

/** Escapes text and keeps its line breaks. */
export function multiline(value: string): string {
  return escapeHtml(value).replace(/\n/g, "<br/>");
}

/** The email's one main action. */
export function emailButton(href: string, label: string, colors: EmailColors = EMAIL_COLORS): string {
  const border = colors.buttonBorder ? `border:1px solid ${colors.buttonBorder};` : "";
  return `<p style="margin:24px 0 8px;"><a href="${escapeHtml(href)}" style="background-color:${colors.button};color:${colors.onButton};${border}padding:12px 26px;text-decoration:none;border-radius:8px;display:inline-block;font-weight:600;">${escapeHtml(label)}</a></p>`;
}

/** A small outlined button beside a fact, such as "Map" next to an address. */
export function emailSmallButton(href: string, label: string, colors: EmailColors = EMAIL_COLORS): string {
  return `<a href="${escapeHtml(href)}" style="display:inline-block;margin:2px 0;padding:3px 10px;background-color:#ffffff;border:1px solid ${colors.border};border-radius:8px;color:${colors.link};font-size:13px;font-weight:600;text-decoration:none;white-space:nowrap;">${escapeHtml(label)}</a>`;
}

/** An inline text link. */
export function emailLink(href: string, label: string, colors: EmailColors = EMAIL_COLORS): string {
  return `<a href="${escapeHtml(href)}" style="color:${colors.link};">${escapeHtml(label)}</a>`;
}

/** Secondary actions as a row of text links, for under the button. Links with no href are left out. */
export function emailLinks(links: { href?: string | null; label: string }[]): string {
  const html = links
    .filter((l) => l.href)
    .map((l) => emailLink(l.href!, l.label))
    .join(" &nbsp;·&nbsp; ");
  return html ? `<p style="margin:12px 0;">${html}</p>` : "";
}

/** "Or copy this link:" with the link itself, for invites whose button may not work. */
export function emailCopyLink(href: string): string {
  return `<p style="${EMAIL_SMALL_STYLE}margin:16px 0 0;">Or copy this link:<br/><span style="word-break:break-all;">${escapeHtml(href)}</span></p>`;
}

/**
 * An item from a list: its photo when it has one, its name, and a line under
 * it such as "2 of them · $89.99 each · Amazon".
 */
export function emailItemCard(opts: { title: string; imageUrl?: string | null; details?: string | null }): string {
  const cell = `font-family:${EMAIL_FONT_FAMILY};vertical-align:top;`;
  const photo = opts.imageUrl
    ? `<td style="${cell}width:76px;padding-right:14px;"><img src="${escapeHtml(opts.imageUrl)}" alt="" width="76" height="76" style="display:block;width:76px;height:76px;object-fit:contain;border-radius:10px;border:1px solid #E6ECEE;background:#ffffff;" /></td>`
    : "";
  const details = opts.details
    ? `<p style="margin:4px 0 0;font-size:14px;color:${EMAIL_MUTED};">${escapeHtml(opts.details)}</p>`
    : "";
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;margin:4px 0 16px;"><tr>${photo}<td style="${cell}"><p style="margin:0;font-weight:600;font-size:16px;color:${EMAIL_TEXT};">${escapeHtml(opts.title)}</p>${details}</td></tr></table>`;
}

/** Someone's own words, such as a gift message, set off from the rest. */
export function emailQuote(text: string, byName?: string | null, colors: EmailColors = EMAIL_COLORS): string {
  const by = byName ? `<br/><span style="font-size:13px;color:${EMAIL_MUTED};">${escapeHtml(byName)}</span>` : "";
  return `<p style="margin:16px 0;padding:12px 14px;background:${colors.tint};border-radius:10px;">${multiline(text)}${by}</p>`;
}

/**
 * The layout every email shares: the Regibee wordmark, a white card with the
 * email's heading and body, and the fine print under the card.
 *
 * - `preheader` is the line mail apps show under the subject in the inbox.
 *   It's hidden in the email itself. Without one, the inbox shows the first
 *   words of the email.
 * - `eyebrow` is a small line above the heading, usually the list or event.
 * - `heading` says what happened, in a few words.
 * - `footer` says why the person got the email, and how to stop it where
 *   they can. It's plain HTML, already escaped.
 *
 * `banner` is a picture across the top of the card, edge to edge, such as an
 * invitation's. `colors` are for an email in its event's colors. `body` is
 * HTML the template has already escaped.
 */
export function emailLayout(opts: {
  banner?: { src: string; alt: string; href: string } | null;
  colors?: EmailColors | null;
  preheader?: string | null;
  eyebrow?: string | null;
  /** Left out when empty. */
  heading: string;
  body: string;
  footer?: string | null;
}): string {
  const font = `font-family:${EMAIL_FONT_FAMILY};`;
  const colors = opts.colors ?? EMAIL_COLORS;
  const preheader = opts.preheader
    ? `<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:${colors.tint};">${escapeHtml(opts.preheader)}${"&#8204;&nbsp;".repeat(40)}</div>`
    : "";
  const eyebrow = opts.eyebrow
    ? `<p style="margin:0 0 6px;font-size:13px;color:${EMAIL_MUTED};">${escapeHtml(opts.eyebrow)}</p>`
    : "";
  const heading = opts.heading
    ? `<h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;font-weight:700;color:${EMAIL_TEXT};">${escapeHtml(opts.heading)}</h1>`
    : "";
  const footer = opts.footer
    ? `<tr><td style="${font}padding:16px 6px 0;font-size:13px;line-height:1.6;color:${EMAIL_MUTED};">${opts.footer}</td></tr>`
    : "";
  const text = `color:${EMAIL_TEXT};font-size:15px;line-height:1.55;`;
  // With a banner, the card is two rows: the picture, then the words. Its
  // corners are rounded by hand, since mail apps don't clip a picture to the
  // card. The words under "alt" show while pictures are blocked.
  const edge = `1px solid ${colors.border}`;
  const card = opts.banner
    ? `<tr><td style="${font}background:#ffffff;border:${edge};border-bottom:0;border-radius:16px 16px 0 0;padding:0;font-size:15px;line-height:1.55;"><a href="${escapeHtml(opts.banner.href)}" style="color:${colors.link};"><img src="${escapeHtml(opts.banner.src)}" alt="${escapeHtml(opts.banner.alt)}" width="558" style="display:block;width:100%;height:auto;border:0;border-radius:15px 15px 0 0;" /></a></td></tr>
<tr><td style="${font}background:#ffffff;border:${edge};border-top:0;border-radius:0 0 16px 16px;padding:24px;${text}">`
    : `<tr><td style="${font}background:#ffffff;border:${edge};border-radius:16px;padding:26px 24px;${text}">`;
  return withEmailFont(`<div style="background:${colors.tint};padding:24px 12px 32px;color:${EMAIL_TEXT};font-size:15px;line-height:1.55;">
${preheader}<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto;border-collapse:separate;">
<tr><td style="${font}padding:0 6px 14px;font-size:20px;font-weight:700;color:${colors.link};">Regibee</td></tr>
${card}
${eyebrow}${heading}
${opts.body}
</td></tr>
${footer}
</table>
</div>`);
}
