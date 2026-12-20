// Server-only: keeping each email to an event's guests as it was sent, and
// opening it later (src/lib/sent-email-copies.ts says what a copy is).
//
// Copies are saved after the emails go, and a failure is only logged. The
// guests have their email by then, so it must never look like a failed send.
// The host's page draws an email with no copy from the event as it is now, as
// it does for every email from before copies were kept.

import { supabaseAdmin } from "@/lib/supabase-admin";
import { EVENT_IMAGES_BUCKET, eventImageUrlPrefix } from "@/lib/event-images";
import { emailCopies, fillGreeting, newGreetingSlot, type EmailToKeep } from "@/lib/sent-email-copies";

/** Where an email came from: a send (event_sends) or a message (event_messages). */
export type EmailSource = { sendId: string } | { messageId: string };

/** An email as one guest got it. */
export interface SavedEmail {
  subject: string;
  /** "Maya via Regibee" */
  from: string;
  html: string;
}

/** How long to wait for the design's picture. It's drawn when it's first asked for. */
const PICTURE_WAIT_MS = 10_000;

/** The pictures kept for sent emails, among the event's others (event-images). */
const PICTURE_PREFIX = "sent-";

/**
 * Keeps the emails that went out. `build` makes each one's copy, with the
 * slot it's given in place of the greeting's name.
 */
export async function keepSentEmails(
  source: EmailSource,
  about: { subject: string; from: string },
  build: (slot: string) => EmailToKeep[] | Promise<EmailToKeep[]>,
): Promise<void> {
  try {
    const slot = newGreetingSlot();
    const copies = emailCopies(await build(slot), slot).map((copy) => ({ ...copy, id: crypto.randomUUID() }));
    if (copies.length === 0) return;
    const { error } = await supabaseAdmin.from("event_email_copies").insert(
      copies.map(({ id, html }) => ({
        id,
        send_id: "sendId" in source ? source.sendId : null,
        message_id: "messageId" in source ? source.messageId : null,
        subject: about.subject,
        from_name: about.from,
        html,
        greeting_slot: html.includes(slot) ? slot : null,
      })),
    );
    if (error) throw new Error(error.message);
    const { error: guestError } = await supabaseAdmin
      .from("event_email_copy_guests")
      .insert(copies.flatMap((copy) => copy.guests.map((g) => ({ copy_id: copy.id, guest_id: g.id, greeting: g.greeting }))));
    if (guestError) {
      // Without its guests, a copy can't say whose it is.
      await supabaseAdmin.from("event_email_copies").delete().in("id", copies.map((copy) => copy.id));
      throw new Error(guestError.message);
    }
  } catch (err) {
    console.error("[sent-emails] Failed to keep a copy:", err);
  }
}

/**
 * Saves the invitation's design as a file, since its usual address
 * (src/app/api/event-card) draws the event as it is now. `url` is that
 * address, as the email has it. Emails with the same design share a file.
 * Returns the file's address, or `url` when it couldn't be saved.
 */
export async function keepDesignPicture(eventId: string, url: string): Promise<string> {
  try {
    const { searchParams } = new URL(url);
    const version = (searchParams.get("v") ?? "").replace(/[^\w-]/g, "");
    if (!version) return url;
    const name = `${PICTURE_PREFIX}${version}${searchParams.get("hosts") === "0" ? "-no-hosts" : ""}.png`;
    const storage = supabaseAdmin.storage.from(EVENT_IMAGES_BUCKET);
    const kept = `${eventImageUrlPrefix(eventId)}${name}`;
    const { data: found } = await storage.list(eventId, { search: name, limit: 1 });
    if (found?.some((file) => file.name === name)) return kept;
    const response = await fetch(url, { signal: AbortSignal.timeout(PICTURE_WAIT_MS) });
    if (!response.ok || !response.headers.get("content-type")?.startsWith("image/png")) {
      throw new Error(`The picture answered ${response.status}`);
    }
    const { error } = await storage.upload(`${eventId}/${name}`, await response.arrayBuffer(), {
      contentType: "image/png",
      cacheControl: "31536000",
      upsert: true,
    });
    if (error) throw error;
    return kept;
  } catch (err) {
    console.error("[sent-emails] Failed to keep a design's picture:", err);
    return url;
  }
}

/** Deletes the pictures keepDesignPicture saved, once the event and its copies are gone. */
export async function deleteKeptPictures(eventId: string): Promise<void> {
  try {
    const storage = supabaseAdmin.storage.from(EVENT_IMAGES_BUCKET);
    const { data, error } = await storage.list(eventId, { search: PICTURE_PREFIX, limit: 1000 });
    if (error) throw error;
    const paths = (data ?? []).filter((file) => file.name.startsWith(PICTURE_PREFIX)).map((file) => `${eventId}/${file.name}`);
    if (paths.length > 0) await storage.remove(paths);
  } catch (err) {
    console.error("[sent-emails] Failed to delete an event's kept pictures:", err);
  }
}

/** Whether the send or message is one of the event's. A message a host deleted isn't shown any more. */
async function belongsTo(eventId: string, source: EmailSource): Promise<boolean> {
  const { data } =
    "sendId" in source
      ? await supabaseAdmin.from("event_sends").select("id").eq("event_id", eventId).eq("id", source.sendId).maybeSingle()
      : await supabaseAdmin
          .from("event_messages")
          .select("id")
          .eq("event_id", eventId)
          .eq("id", source.messageId)
          .is("removed_at", null)
          .maybeSingle();
  return Boolean(data);
}

/**
 * A sent email as `guestId` got it, or as one of its guests did without one.
 * Null when there's no copy, or that guest has none. Check first that the
 * viewer may see the event's emails.
 */
export async function loadSentEmail(eventId: string, source: EmailSource, guestId: string | null): Promise<SavedEmail | null> {
  if (!(await belongsTo(eventId, source))) return null;
  const [column, id] = "sendId" in source ? (["send_id", source.sendId] as const) : (["message_id", source.messageId] as const);
  const { data: copies, error } = await supabaseAdmin
    .from("event_email_copies")
    .select("id, subject, from_name, greeting_slot")
    .eq(column, id)
    .order("created_at")
    .order("id");
  if (error) throw new Error(error.message);
  if (!copies || copies.length === 0) return null;

  let query = supabaseAdmin
    .from("event_email_copy_guests")
    .select("copy_id, guest_id, greeting")
    .in("copy_id", copies.map((copy) => copy.id));
  if (guestId) query = query.eq("guest_id", guestId);
  const { data: got, error: guestError } = await query.order("guest_id").limit(1).maybeSingle();
  if (guestError) throw new Error(guestError.message);
  if (guestId && !got) return null;

  // With every guest removed since, the first version still shows what went out.
  const copy = copies.find((c) => c.id === got?.copy_id) ?? copies[0];
  const { data: kept, error: htmlError } = await supabaseAdmin.from("event_email_copies").select("html").eq("id", copy.id).single();
  if (htmlError) throw new Error(htmlError.message);
  return {
    subject: copy.subject as string,
    from: copy.from_name as string,
    html: fillGreeting(kept.html as string, copy.greeting_slot as string | null, (got?.greeting as string | null) ?? null),
  };
}
