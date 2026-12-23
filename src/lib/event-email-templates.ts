/**
 * HTML for the emails about co-hosts, linked registries, gift exchanges and
 * the hosts' weekly to-dos.
 * Pure functions, like src/lib/email-templates.ts: event-email.ts sends them
 * and Storybook previews them. Every value is escaped, because guests and
 * hosts type names, wishlists and addresses. Every template returns its HTML
 * through emailLayout, which sets the font.
 */

import {
  EMAIL_BOX_STYLE,
  EMAIL_MUTED,
  EMAIL_SMALL_STYLE,
  emailButton,
  emailCopyLink,
  emailLayout,
  emailLink,
  escapeHtml,
  multiline,
} from "./email-font.ts";
import type { CoHostRole } from "./event-host-roles.ts";
import { planCountdown, type PlanWeek } from "./plan-week.ts";

/** Tells a registry's owners that someone linked it to their event. */
export function registryLinkedHtml(opts: {
  ownerName: string;
  linkedByName: string;
  registryTitle: string;
  eventTitle: string;
  eventDate?: string | null;
  eventUrl: string;
  registryDashboardUrl: string;
}): string {
  const when = opts.eventDate ? ` on ${escapeHtml(opts.eventDate)}` : "";
  return emailLayout({
    preheader: `Guests see your list on the invitation. ${opts.linkedByName} can't change it.`,
    eyebrow: opts.registryTitle,
    heading: `${opts.linkedByName} added your list to an event`,
    body: `
      <p><strong>${escapeHtml(opts.linkedByName)}</strong> linked <em>${escapeHtml(opts.registryTitle)}</em> to <strong>${escapeHtml(opts.eventTitle)}</strong>${when}.</p>
      <p>Guests see your list on the invitation, so they know what to bring. ${escapeHtml(opts.linkedByName)} can't change your list or see who gave what.</p>
      ${emailButton(opts.eventUrl, "See the invitation")}
      <p style="${EMAIL_SMALL_STYLE}">Didn't expect this? You can unlink it from ${emailLink(opts.registryDashboardUrl, "your list's page")}.</p>`,
    footer: `You're getting this because you manage ${escapeHtml(opts.registryTitle)} on Regibee.`,
  });
}

export function coHostInviteSubject(inviterName: string, eventTitle: string): string {
  return `${inviterName} asked you to co-host ${eventTitle}`;
}

/** What each role lets a co-host do, in their invitation. */
const CO_HOST_INVITE_LINES: Record<CoHostRole, string> = {
  view: "You'll see the guest list and RSVPs as they come in. You won't be able to change the event or message guests.",
  plan: "You can change the plan: the to-dos, supplies, games, schedule and costs. You'll see the guest list and RSVPs, but won't be able to change the guests or the event.",
  add_guests:
    "You can add guests, send them invitations and reminders, and change the ones you added. You'll see everyone's RSVPs as they come in.",
  manage_guests:
    "You can add guests, change anyone on the guest list, send invitations, reminders and messages, and see RSVPs. You won't be able to change the event itself.",
  edit: "Co-hosts can edit the event, add guests, send invitations and reminders, see RSVPs and draw names.",
};

/** Invites someone to co-host an event. */
export function coHostInviteHtml(opts: {
  inviterName: string;
  eventTitle: string;
  inviteUrl: string;
  /** What they'll be able to do (src/lib/event-host-roles.ts). Missing means "edit". */
  role?: CoHostRole;
}): string {
  return emailLayout({
    preheader: opts.role === "view"
      ? `${opts.inviterName} asked you to follow along as a co-host on Regibee.`
      : `${opts.inviterName} asked you to co-host on Regibee.`,
    eyebrow: `From ${opts.inviterName}`,
    heading: `Co-host ${opts.eventTitle}`,
    body: `
      <p><strong>${escapeHtml(opts.inviterName)}</strong> asked you to co-host <strong>${escapeHtml(opts.eventTitle)}</strong>.</p>
      <p>${CO_HOST_INVITE_LINES[opts.role ?? "edit"]}</p>
      ${emailButton(opts.inviteUrl, "Co-host this event")}
      ${emailCopyLink(opts.inviteUrl)}`,
    footer: `You're getting this because ${escapeHtml(opts.inviterName)} entered your email address on Regibee. The invitation expires in 14 days. If you don't know them, you can ignore this email.`,
  });
}

/** Tells a co-host that the owner handed them the event (handOffEvent). */
export function eventHandedOffHtml(opts: {
  fromName: string;
  eventTitle: string;
  eventDate?: string | null;
  eventUrl: string;
}): string {
  const when = opts.eventDate ? ` on ${escapeHtml(opts.eventDate)}` : "";
  return emailLayout({
    preheader: `You're now the host of ${opts.eventTitle}.`,
    eyebrow: `From ${opts.fromName}`,
    heading: `${opts.eventTitle} is yours now`,
    body: `
      <p><strong>${escapeHtml(opts.fromName)}</strong> made you the host of <strong>${escapeHtml(opts.eventTitle)}</strong>${when}.</p>
      <p>You can now cancel or delete the event and manage its co-hosts. ${escapeHtml(opts.fromName)} is still a co-host and can edit it, unless you change that.</p>
      ${emailButton(opts.eventUrl, "Open the event")}`,
    footer: `You're getting this because you co-host ${escapeHtml(opts.eventTitle)} on Regibee.`,
  });
}

export function listRequestSubject(hostName: string, listNoun: string, eventTitle: string): string {
  return `${hostName} asked you to make a ${listNoun} for ${eventTitle}`;
}

/**
 * Asks the person an event is for to make a gift list. The list is linked to
 * the event as soon as they make it.
 */
export function listRequestHtml(opts: {
  honoreeName: string;
  hostName: string;
  eventTitle: string;
  eventDate?: string | null;
  /** "baby registry", "birthday wishlist". */
  listNoun: string;
  requestUrl: string;
}): string {
  const when = opts.eventDate ? ` on ${escapeHtml(opts.eventDate)}` : "";
  return emailLayout({
    preheader: `So guests know what you'd like. Add things from any store.`,
    eyebrow: opts.eventTitle,
    heading: `${opts.hostName} asked you to make a ${opts.listNoun}`,
    body: `
      <p><strong>${escapeHtml(opts.hostName)}</strong> is planning <strong>${escapeHtml(opts.eventTitle)}</strong>${when}, and asked you to make a ${escapeHtml(opts.listNoun)} so guests know what you'd like.</p>
      <p>Add things from any store. Your list is linked to the invitation as soon as you make it, and guests reserve gifts without needing an account. ${escapeHtml(opts.hostName)} can't change your list.</p>
      ${emailButton(opts.requestUrl, `Make my ${opts.listNoun}`)}
      ${emailCopyLink(opts.requestUrl)}`,
    footer: `You're getting this because ${escapeHtml(opts.hostName)} entered your email address on Regibee. If you don't know them, you can ignore this email.`,
  });
}

/** Tells the host that the person they asked made their list (acceptListRequest). */
export function listMadeHtml(opts: {
  honoreeName: string;
  /** "baby registry", "birthday wishlist". */
  listNoun: string;
  eventTitle: string;
  eventUrl: string;
}): string {
  return emailLayout({
    preheader: `It's on your invitation to ${opts.eventTitle}.`,
    eyebrow: opts.eventTitle,
    heading: `${opts.honoreeName} made their ${opts.listNoun}`,
    body: `
      <p>It's on your invitation to <strong>${escapeHtml(opts.eventTitle)}</strong>, so guests can see it when they open it.</p>
      ${emailButton(opts.eventUrl, "Open the event")}`,
    footer: `You're getting this because ${escapeHtml(opts.honoreeName)} was asked to make a ${escapeHtml(opts.listNoun)} for an event you host on Regibee.`,
  });
}

export function exchangeDrawSubject(eventTitle: string, redraw: boolean): string {
  return redraw ? `New Secret Santa name for ${eventTitle}` : `Your Secret Santa name for ${eventTitle}`;
}

/** Tells one person in a gift exchange whose name they drew. */
export function exchangeAssignmentHtml(opts: {
  giverName: string;
  gifteeName: string;
  eventTitle: string;
  hostName: string;
  budget?: string | null;
  /** "Saturday, December 19, 2026" */
  eventDate?: string | null;
  mailed: boolean;
  wishlist?: { url: string; title?: string | null } | null;
  giftIdeas?: string | null;
  shippingAddress?: string | null;
  /** The giver's own link: it shows their person and their own wishlist. */
  pageUrl: string;
  /** Names were drawn a second time, so this replaces an earlier email. */
  redraw?: boolean;
  /** The giver is the host, taking part too. */
  giverIsHost?: boolean;
  /**
   * Why it's sent again after the draw: a reminder before the event, or
   * because their person just added a wishlist or gift ideas.
   */
  reason?: "reminder" | "wishlist";
  /** For a reminder: days until the event. */
  daysLeft?: number;
}): string {
  const facts: string[] = [];
  if (opts.budget) facts.push(`<strong>Budget:</strong> ${escapeHtml(opts.budget)}`);
  if (opts.eventDate) {
    facts.push(`<strong>${opts.mailed ? "Mail it in time for" : "Bring it on"}:</strong> ${escapeHtml(opts.eventDate)}`);
  }
  if (opts.wishlist) {
    facts.push(`<strong>Their wishlist:</strong> ${emailLink(opts.wishlist.url, opts.wishlist.title || opts.wishlist.url)}`);
  }
  if (opts.giftIdeas) facts.push(`<strong>Their gift ideas:</strong><br/>${multiline(opts.giftIdeas)}`);
  if (opts.mailed && opts.shippingAddress) {
    facts.push(`<strong>Mail it to:</strong><br/>${multiline(opts.shippingAddress)}`);
  }
  const none =
    !opts.wishlist && !opts.giftIdeas
      ? `<p>${escapeHtml(opts.gifteeName)} hasn't added a wishlist or gift ideas yet. Your link below shows them as soon as they do.</p>`
      : "";

  const days = opts.daysLeft === 1 ? "1 day" : `${opts.daysLeft} days`;
  return emailLayout({
    preheader:
      opts.reason === "reminder"
        ? opts.mailed
          ? "Mail it soon so it arrives in time."
          : "Their latest wishlist is in here."
        : opts.reason === "wishlist"
          ? "See what they'd like. Keep it a secret!"
          : "Keep it a secret!",
    eyebrow:
      opts.reason === "reminder" && opts.daysLeft
        ? `${opts.eventTitle} is in ${days}`
        : opts.redraw && !opts.reason
          ? `${opts.eventTitle} · names drawn again`
          : opts.eventTitle,
    heading:
      opts.reason === "reminder"
        ? `Time to get a gift for ${opts.gifteeName}`
        : opts.reason === "wishlist"
          ? `${opts.gifteeName} added a wishlist`
          : `You're getting a gift for ${opts.gifteeName}`,
    body: `
      ${
        opts.redraw && !opts.reason
          ? `<p>${escapeHtml(opts.hostName)} drew names again, so this replaces the name you got before.</p>`
          : ""
      }
      ${facts.length > 0 ? `<p style="${EMAIL_BOX_STYLE}">${facts.join("<br/><br/>")}</p>` : ""}
      ${none}
      <p>Keep it a secret! Nobody else knows who drew whom${opts.giverIsHost ? "" : `, not even ${escapeHtml(opts.hostName)}`}.</p>
      ${emailButton(opts.pageUrl, "See your Secret Santa page")}
      <p style="${EMAIL_SMALL_STYLE}">This link is just for you. It always shows your person's latest wishlist${opts.mailed ? " and address" : ""}.</p>`,
    footer: `You're getting this because you joined the gift exchange for ${escapeHtml(opts.eventTitle)} on Regibee. Reply to this email to reach ${escapeHtml(opts.hostName)}.`,
  });
}

/** Dark enough to read on the white card (6.6:1). */
const PAST_DUE = "#b42318";

/**
 * On a Monday before the party, to each host who can change the plan: the
 * to-dos that are past due or due by Sunday, and whose each one is
 * (src/lib/plan-week.ts). It has no costs in it.
 */
export function planWeekHtml(opts: { eventTitle: string; week: PlanWeek; todosUrl: string; settingsUrl: string }): string {
  const { count, groups, more, daysToGo } = opts.week;
  const first = groups[0].todos.slice(0, 3).map((todo) => todo.label);
  const row = (todo: PlanWeek["groups"][number]["todos"][number]) => `
        <tr>
          <td style="padding:8px 12px 8px 0;border-top:1px solid #e9eaeb;vertical-align:top;">${escapeHtml(todo.label)}</td>
          <td style="padding:8px 0;border-top:1px solid #e9eaeb;vertical-align:top;text-align:right;white-space:nowrap;font-size:13px;line-height:23px;color:${todo.late ? PAST_DUE : EMAIL_MUTED};">${escapeHtml(todo.when)}</td>
        </tr>`;
  return emailLayout({
    preheader: `${first.join(", ")}${count > first.length ? " and more" : ""}.`,
    eyebrow: opts.eventTitle,
    heading: count === 1 ? "1 thing to do this week" : `${count} things to do this week`,
    body: `
      <p>${escapeHtml(planCountdown(daysToGo))}.</p>
      ${groups
        .map(
          (group) => `
      ${group.who ? `<p style="margin:20px 0 6px;font-weight:600;">${escapeHtml(group.who)}</p>` : ""}
      <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;margin:0 0 8px;">${group.todos.map(row).join("")}
      </table>`,
        )
        .join("")}
      ${more > 0 ? `<p style="${EMAIL_SMALL_STYLE}">And ${more} more on the Planning tab.</p>` : ""}
      ${emailButton(opts.todosUrl, "Open the to-dos")}`,
    footer: `You're getting this because you help host ${escapeHtml(opts.eventTitle)} on Regibee. It goes out on Mondays before the party, when something is due. ${emailLink(opts.settingsUrl, "Turn off planning emails")}`,
  });
}
