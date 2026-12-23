// Server-only: which account a name in Gift ideas stands for, and the
// reminders that come from it (#197). The rules are in src/lib/gift-ideas.ts.
//
// A link counts only while the owner follows the person and they approved it.
// When either ends that, the name isn't linked any more and nothing reminds.
//
// These read with the service-role client and take a raw user id, so only
// call them with an id you got from auth, or from the birthday cron job. What
// they return is only for that account: never show it to anyone else, the
// person least of all. Never export them from a "use server" file.

import { cache } from "react";
import {
  recipientKey,
  savedIdeasByPerson,
  type IdeaPeople,
  type SavedIdeas,
} from "@/lib/gift-ideas";
import { displayName } from "@/lib/profile-link";
import { profilePhotoUrl } from "@/lib/profile-photos";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { withoutSuspended } from "@/lib/suspensions-server";

interface FollowedPerson {
  id: string;
  public_id: string;
  full_name: string | null;
  avatar_url: string | null;
}

/** The names this account linked. None until 20261222084316_gift_idea_people.sql has run. */
async function linksOf(ownerId: string): Promise<{ recipientKey: string; personId: string }[]> {
  const { data, error } = await supabaseAdmin
    .from("gift_idea_people")
    .select("recipient_key, person_id")
    .eq("owner_id", ownerId);
  if (error) return [];
  return (data ?? []).map((row) => ({ recipientKey: row.recipient_key as string, personId: row.person_id as string }));
}

/** Everyone this account follows who approved it, by name. */
export async function followedPeople(ownerId: string): Promise<FollowedPerson[]> {
  const { data, error } = await supabaseAdmin
    .from("follows")
    .select("person:profiles!follows_followee_id_fkey(id, public_id, full_name, avatar_url)")
    .eq("follower_id", ownerId)
    .eq("status", "approved");
  if (error) {
    console.error("[gift-ideas] Failed to read who an account follows:", error);
    return [];
  }
  const people = await withoutSuspended(
    ((data ?? []) as unknown as { person: FollowedPerson | null }[]).flatMap((row) => row.person ?? []),
    (person) => person.id,
  );
  return people.sort((a, b) => displayName(a).localeCompare(displayName(b)));
}

/** For the Gift ideas page: who the names can stand for, and who they do. */
export async function loadIdeaPeople(ownerId: string): Promise<IdeaPeople> {
  const [people, links] = await Promise.all([followedPeople(ownerId), linksOf(ownerId)]);
  // Account ids stay on the server.
  const publicIds = new Map(people.map((person) => [person.id, person.public_id]));
  return {
    people: people.map((person) => ({
      publicId: person.public_id,
      name: displayName(person),
      photoUrl: profilePhotoUrl(person),
    })),
    links: links.flatMap((link) => {
      const publicId = publicIds.get(link.personId);
      return publicId ? [{ recipientKey: link.recipientKey, publicId }] : [];
    }),
  };
}

/** Someone this account has ideas for. `personId` and `publicId` are for matching, on the server. */
export interface SavedIdeasForPerson extends SavedIdeas {
  personId: string;
  publicId: string;
}

/**
 * The people this account linked and still has ideas for. Most accounts link
 * nobody, and then it's one read. A reminder is an extra, so a failed read
 * means none, and the page or email it's on goes ahead.
 */
export const savedIdeasFor = cache(async (ownerId: string): Promise<SavedIdeasForPerson[]> => {
  try {
    const links = await linksOf(ownerId);
    if (links.length === 0) return [];
    const [{ data: follows, error: followsError }, { data: ideas, error: ideasError }] = await Promise.all([
      supabaseAdmin
        .from("follows")
        .select("person:profiles!follows_followee_id_fkey(id, public_id)")
        .eq("follower_id", ownerId)
        .eq("status", "approved")
        .in("followee_id", [...new Set(links.map((link) => link.personId))]),
      supabaseAdmin.from("gift_ideas").select("recipient, created_at").eq("owner_id", ownerId).is("bought_at", null),
    ]);
    if (followsError || ideasError) throw followsError ?? ideasError;
    const saved = savedIdeasByPerson(
      (ideas ?? []).map((idea) => ({
        recipient: idea.recipient as string,
        createdAt: idea.created_at as string,
        boughtAt: null,
      })),
      links,
    );
    return ((follows ?? []) as unknown as { person: { id: string; public_id: string } | null }[]).flatMap(({ person }) => {
      const ideasForThem = person ? saved.get(person.id) : undefined;
      return person && ideasForThem ? [{ ...ideasForThem, personId: person.id, publicId: person.public_id }] : [];
    });
  } catch (error) {
    console.error("[gift-ideas] Failed to read the reminders:", error);
    return [];
  }
});

/**
 * How many ideas this account still has for the people on one page of its gift
 * history: by the names it uses for them, or by a profile it linked. An extra,
 * so a failed read means none.
 */
export async function countIdeasFor(ownerId: string, people: { names: string[]; publicIds: string[] }): Promise<number> {
  try {
    const [{ data, error }, { links }] = await Promise.all([
      supabaseAdmin.from("gift_ideas").select("recipient").eq("owner_id", ownerId).is("bought_at", null),
      loadIdeaPeople(ownerId),
    ]);
    if (error) throw error;
    const keys = new Set([
      ...people.names.map(recipientKey),
      ...links.filter((link) => people.publicIds.includes(link.publicId)).map((link) => link.recipientKey),
    ]);
    keys.delete("");
    return (data ?? []).filter((idea) => keys.has(recipientKey(idea.recipient as string))).length;
  } catch (error) {
    console.error("[gift-ideas] Failed to count ideas:", error);
    return 0;
  }
}

/** The part of a reminder a page may hold: what the owner calls them, and how many. */
export function reminderOf(saved: SavedIdeasForPerson | undefined): SavedIdeas | null {
  return saved ? { name: saved.name, count: saved.count } : null;
}

/** Forgets the links of names that no idea has any more, after one is deleted or renamed. */
export async function dropUnusedLinks(ownerId: string): Promise<void> {
  const links = await linksOf(ownerId);
  if (links.length === 0) return;
  const { data, error } = await supabaseAdmin.from("gift_ideas").select("recipient").eq("owner_id", ownerId);
  if (error) return;
  const used = new Set((data ?? []).map((idea) => recipientKey(idea.recipient as string)));
  const unused = links.map((link) => link.recipientKey).filter((key) => !used.has(key));
  if (unused.length === 0) return;
  await supabaseAdmin.from("gift_idea_people").delete().eq("owner_id", ownerId).in("recipient_key", unused);
}
