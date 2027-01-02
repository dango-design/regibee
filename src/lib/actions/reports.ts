"use server";

import { after } from "next/server";
import { findEventBySlug } from "@/lib/event-links";
import { eventHostIds } from "@/lib/events-server";
import { findListBySlug } from "@/lib/list-links";
import { sendEmail } from "@/lib/mailer";
import { FROM } from "@/lib/email-senders";
import { reportReceivedHtml } from "@/lib/email-templates";
import { findProfile } from "@/lib/profile-page";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { getViewer } from "@/lib/viewer";
import { reportAddressHash, requestAddress, type ReportCopy } from "@/lib/reports-server";
import {
  DAILY_REPORTS_PER_ACCOUNT,
  DAILY_REPORTS_PER_ADDRESS,
  DAILY_SIGNED_OUT_REPORTS,
  REPORTS_EMAIL,
  TOO_MANY_REPORTS,
  cleanReportNote,
  isReportReason,
  reasonLabel,
  reportSubject,
  type ReportKind,
  type ReportReason,
  type ReportTarget,
} from "@/lib/reports";

// Reporting a profile, a comment on an invitation, an invitation or a list
// (see "Reports" in .claude/rules/reports.md). Anyone who can see the thing
// can report it, signed in or out. The report is saved in content_reports and
// emailed to the support team. Nobody else is told, and the person reported
// never learns who reported them.

const COMMENT_ID = /^[0-9a-f-]{36}$/i;
const DAY_MS = 24 * 60 * 60 * 1000;

/** One answer for anything that isn't there or that this person can't see. */
const NOT_FOUND = "This isn't here anymore. Reload the page and try again.";

export interface SendReportInput {
  target: ReportTarget;
  reason: ReportReason;
  note?: string | null;
}

/** What a report is about, once found. */
interface Found {
  kind: ReportKind;
  reportedUserId: string | null;
  registryId?: string | null;
  eventId?: string | null;
  commentId?: string | null;
  photoId?: string | null;
  copy: ReportCopy;
}

async function profileName(userId: string): Promise<string | null> {
  const { data } = await supabaseAdmin.from("profiles").select("full_name").eq("id", userId).maybeSingle();
  return (data?.full_name as string | null)?.trim() || null;
}

/** Finds what's reported, if this person can see it. */
async function findTarget(target: ReportTarget, viewerId: string | null): Promise<Found | { error: string }> {
  if (!target || typeof target !== "object") return { error: NOT_FOUND };

  if (target.kind === "profile") {
    if (typeof target.profile !== "string") return { error: NOT_FOUND };
    const profile = await findProfile(target.profile);
    if (!profile) return { error: NOT_FOUND };
    if (profile.id === viewerId) return { error: "You can't report yourself." };
    return { kind: "profile", reportedUserId: profile.id, copy: { name: profile.full_name?.trim() || null } };
  }

  if (target.kind === "list") {
    if (typeof target.slug !== "string") return { error: NOT_FOUND };
    const link = await findListBySlug(target.slug);
    if (!link) return { error: NOT_FOUND };
    const { data: list } = await supabaseAdmin
      .from("registries")
      .select("id, title, owner_id, is_private")
      .eq("id", link.id)
      .maybeSingle();
    // A private list's page is not found for anyone but its managers.
    if (!list || list.is_private) return { error: NOT_FOUND };
    const ownerId = list.owner_id as string;
    if (ownerId === viewerId) return { error: "You can't report your own list." };
    return {
      kind: "list",
      reportedUserId: ownerId,
      registryId: list.id as string,
      copy: { title: list.title as string, name: await profileName(ownerId) },
    };
  }

  if (target.kind === "event" || target.kind === "comment" || target.kind === "photo") {
    if (typeof target.slug !== "string") return { error: NOT_FOUND };
    const event = await findEventBySlug(target.slug);
    if (!event) return { error: NOT_FOUND };

    if (target.kind === "event") {
      if (event.owner_id === viewerId) return { error: "You can't report your own invitation." };
      return {
        kind: "event",
        reportedUserId: event.owner_id,
        eventId: event.id,
        copy: { title: event.title, name: event.hosted_by || (await profileName(event.owner_id)) },
      };
    }

    // Comments and photos show only to guests on their own link and to the
    // hosts, so only they can report one.
    const id = target.kind === "photo" ? target.photoId : target.commentId;
    if (typeof id !== "string" || !COMMENT_ID.test(id)) return { error: NOT_FOUND };
    let readerGuestId: string | null = null;
    if (target.token) {
      if (typeof target.token !== "string") return { error: NOT_FOUND };
      const { data: guest } = await supabaseAdmin
        .from("event_guests")
        .select("id, rsvp_status")
        .eq("event_id", event.id)
        .eq("token", target.token)
        .maybeSingle();
      if (!guest || guest.rsvp_status === "requested" || guest.rsvp_status === "declined") return { error: NOT_FOUND };
      readerGuestId = guest.id as string;
    } else if (!viewerId || !(await eventHostIds(event)).includes(viewerId)) {
      return { error: NOT_FOUND };
    }

    const isPhoto = target.kind === "photo";
    const { data } = await supabaseAdmin
      .from(isPhoto ? "event_photos" : "event_comments")
      .select(isPhoto ? "id, guest_id, author_id, name" : "id, guest_id, author_id, name, body")
      .eq("id", id)
      .eq("event_id", event.id)
      .maybeSingle();
    if (!data) return { error: NOT_FOUND };
    const comment = data as unknown as { id: string; guest_id: string | null; author_id: string | null; name: string | null; body?: string };
    const guestId = comment.guest_id;
    if ((readerGuestId && guestId === readerGuestId) || (comment.author_id && comment.author_id === viewerId)) {
      return { error: isPhoto ? "You can't report your own photo." : "You can't report your own comment." };
    }
    let writerId = comment.author_id;
    if (!writerId && guestId) {
      const { data: writer } = await supabaseAdmin.from("event_guests").select("profile_id").eq("id", guestId).maybeSingle();
      writerId = (writer?.profile_id as string | null) ?? null;
    }
    return {
      kind: target.kind,
      reportedUserId: writerId,
      eventId: event.id,
      ...(isPhoto ? { photoId: comment.id } : { commentId: comment.id }),
      copy: { ...(isPhoto ? {} : { text: comment.body }), name: comment.name ?? null, title: event.title },
    };
  }

  return { error: NOT_FOUND };
}

/** How many reports this account, or this address while signed out, sent in the last day. */
async function overLimit(viewerId: string | null, addressHash: string | null): Promise<boolean | null> {
  const since = new Date(Date.now() - DAY_MS).toISOString();
  const count = (query: PromiseLike<{ count: number | null; error: unknown }>) =>
    Promise.resolve(query).then(({ count, error }) => (error ? null : (count ?? 0)));
  const base = () => supabaseAdmin.from("content_reports").select("id", { count: "exact", head: true }).gte("created_at", since);

  if (viewerId) {
    const sent = await count(base().eq("reporter_id", viewerId));
    return sent === null ? null : sent >= DAILY_REPORTS_PER_ACCOUNT;
  }
  const [everyone, fromAddress] = await Promise.all([
    count(base().is("reporter_id", null)),
    addressHash ? count(base().eq("address_hash", addressHash)) : Promise.resolve(0),
  ]);
  if (everyone === null || fromAddress === null) return null;
  return everyone >= DAILY_SIGNED_OUT_REPORTS || fromAddress >= DAILY_REPORTS_PER_ADDRESS;
}

const WHAT: Record<ReportKind, string> = {
  profile: "a profile",
  comment: "a comment",
  photo: "a photo",
  event: "an invitation",
  list: "a list",
};

/** The lines of the email that say what was reported. */
function emailFacts(kind: ReportKind, copy: ReportCopy): { label: string; value: string }[] {
  const facts: { label: string; value: string }[] = [];
  const add = (label: string, value: string | null | undefined) => {
    if (value?.trim()) facts.push({ label, value: value.trim() });
  };
  if (kind === "profile") add("Person", copy.name);
  if (kind === "comment") {
    add("Comment", copy.text);
    add("Written by", copy.name);
    add("On", copy.title);
  }
  if (kind === "photo") {
    add("Added by", copy.name);
    add("On", copy.title);
  }
  if (kind === "event") {
    add("Invitation", copy.title);
    add("Hosted by", copy.name);
  }
  if (kind === "list") {
    add("List", copy.title);
    add("Owner", copy.name);
  }
  return facts;
}

/**
 * Reports a profile, a comment, an invitation or a list. Anyone who can see
 * it can report it, signed in or out, a few times a day.
 */
export async function sendReport(input: SendReportInput): Promise<{ error: null } | { error: string }> {
  if (!input || typeof input !== "object" || !isReportReason(input.reason)) {
    return { error: "Pick what's wrong first." };
  }
  const cleaned = cleanReportNote(input.note);
  if ("error" in cleaned) return { error: cleaned.error };

  // A guest's anonymous session counts as signed out.
  const viewer = await getViewer();
  const found = await findTarget(input.target, viewer?.id ?? null);
  if ("error" in found) return { error: found.error };

  const address = viewer ? null : await requestAddress();
  const addressHash = address ? reportAddressHash(address) : null;
  const over = await overLimit(viewer?.id ?? null, addressHash);
  if (over === null) return { error: `Your report wasn't sent. Try again, or email ${REPORTS_EMAIL}.` };
  if (over) return { error: TOO_MANY_REPORTS };

  const { error } = await supabaseAdmin.from("content_reports").insert({
    kind: found.kind,
    reason: input.reason,
    note: cleaned.note,
    reporter_id: viewer?.id ?? null,
    reported_user_id: found.reportedUserId,
    registry_id: found.registryId ?? null,
    event_id: found.eventId ?? null,
    comment_id: found.commentId ?? null,
    // Left out otherwise, so the other reports work before the migration runs.
    ...(found.photoId ? { photo_id: found.photoId } : {}),
    copy: found.copy,
    address_hash: addressHash,
  });
  if (error) {
    console.error("[reports] Couldn't save a report:", error);
    return { error: `Your report wasn't sent. Try again, or email ${REPORTS_EMAIL}.` };
  }

  // The report is saved, so the email can go after the answer.
  const replyTo = viewer?.email ?? undefined;
  after(async () => {
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
    try {
      await sendEmail({
        from: FROM,
        to: REPORTS_EMAIL,
        replyTo,
        subject: reportSubject(found.kind, input.reason),
        html: reportReceivedHtml({
          what: WHAT[found.kind],
          reason: reasonLabel(input.reason),
          note: cleaned.note,
          facts: emailFacts(found.kind, found.copy),
          reportsUrl: `${siteUrl}/support/reports`,
          canReply: Boolean(replyTo),
        }),
      });
    } catch (err) {
      console.error("[reports] Couldn't email a report:", err);
    }
  });

  return { error: null };
}
