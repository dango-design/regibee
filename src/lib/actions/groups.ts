"use server";

import { revalidatePath } from "next/cache";
import { requireAccount } from "@/lib/require-account";
import { supabaseAdmin } from "@/lib/supabase-admin";
import {
  addPeopleToGroup,
  checkPeople,
  createGroupFor,
  getGroupForOwner,
  getGroupMembers,
  listGroupsForOwner,
  listRegistryGroupIds,
} from "@/lib/groups-server";
import { MAX_FAMILY, cleanPersonName, householdKey, planCombine, type MemberInput } from "@/lib/households";
import { isEmail } from "@/lib/events";
import { readGroupName, type GroupSummary, type Person } from "@/lib/groups";

// Changes to groups (see src/lib/groups.ts). Only a group's owner can change
// it. The tables are server-only, so every change goes through the
// service-role client after these checks.

type Result<T = object> = ({ error: null } & T) | { error: string };

async function requireGroupOwner(groupId: string) {
  const { user, error } = await requireAccount();
  if (error || !user) return { error: error ?? "You need an account to do this." } as const;
  const group = await getGroupForOwner(groupId, user.id);
  if (!group) return { error: "That group wasn't found." } as const;
  return { error: null, user, group } as const;
}

function revalidateGroup(groupId: string) {
  revalidatePath("/dashboard/events");
  revalidatePath(`/dashboard/groups/${groupId}`);
}

/** Someone the browser sent: one person, or a family as `members`. */
type TypedPerson = Person & { members?: MemberInput[] };

/**
 * What the browser sent, without an account link: only the server sets
 * those. A family sent as one entry with its people in `members` becomes a
 * person each, who share a family (src/lib/households.ts). The family's
 * address goes to its first grown-up without one of their own.
 */
function typedPeople(people: TypedPerson[]): { people: Person[] } | { error: string } {
  const out: Person[] = [];
  for (const [index, person] of (Array.isArray(people) ? people : []).entries()) {
    // Not cut to length here: checkPeople says when it's too long.
    const name = typeof person?.name === "string" ? person.name.replace(/\s+/g, " ").trim() : "";
    const email = typeof person?.email === "string" && person.email.trim() ? person.email.trim().toLowerCase() : null;
    const members = (Array.isArray(person?.members) ? person.members : [])
      .map((m) => ({
        name: cleanPersonName(m?.name),
        email: typeof m?.email === "string" && m.email.trim() ? m.email.trim().toLowerCase() : null,
        kid: m?.kid === true,
      }))
      .filter((m) => m.name);
    if (members.length >= 2) {
      if (members.length > MAX_FAMILY) return { error: `A family can have up to ${MAX_FAMILY} people.` };
      let familyEmail = email && !members.some((m) => m.email === email) ? email : null;
      for (const m of members) {
        if (m.email && !isEmail(m.email)) return { error: `${m.name}'s email doesn't look right.` };
        const own = m.email ?? (!m.kid && familyEmail ? familyEmail : null);
        if (own === familyEmail) familyEmail = null;
        out.push({ name: m.name, email: own, household: `new:${index}`, is_kid: m.kid });
      }
      continue;
    }
    out.push({ name, email });
  }
  return { people: out };
}

/** "New group": makes a group with these people in it. Returns the new group's id. */
export async function createGroup(name: string, people: TypedPerson[] = []): Promise<Result<{ id: string }>> {
  const { user, error: authError } = await requireAccount();
  if (authError || !user) return { error: authError ?? "You need an account to do this." };
  const typed = typedPeople(people);
  if ("error" in typed) return { error: typed.error };
  const created = await createGroupFor(user.id, name, typed.people);
  if (created.error !== null) return { error: created.error };
  revalidateGroup(created.id);
  return { error: null, id: created.id };
}

export async function renameGroup(groupId: string, name: string): Promise<Result> {
  const access = await requireGroupOwner(groupId);
  if (access.error !== null) return { error: access.error };
  const checked = readGroupName(name);
  if ("error" in checked) return { error: checked.error };
  const { error } = await supabaseAdmin.from("groups").update({ name: checked.name }).eq("id", groupId);
  if (error) return { error: "The name wasn't saved. Try again." };
  revalidateGroup(groupId);
  return { error: null };
}

/**
 * Deletes a group. Events made from it keep their guests, and lists shared
 * with it stop being shared with those people.
 */
export async function deleteGroup(groupId: string): Promise<Result> {
  const access = await requireGroupOwner(groupId);
  if (access.error !== null) return { error: access.error };
  const { error } = await supabaseAdmin.from("groups").delete().eq("id", groupId);
  if (error) return { error: "The group wasn't deleted. Try again." };
  revalidatePath("/dashboard/events");
  revalidatePath("/dashboard/following");
  return { error: null };
}

/**
 * Adds people to a group, skipping anyone already in it. An entry with two
 * or more people in `members` is a family, kept together.
 */
export async function addGroupMembers(
  groupId: string,
  people: TypedPerson[],
): Promise<Result<{ added: number; alreadyListed: number }>> {
  const access = await requireGroupOwner(groupId);
  if (access.error !== null) return { error: access.error };
  const typed = typedPeople(people);
  if ("error" in typed) return { error: typed.error };
  const result = await addPeopleToGroup(groupId, typed.people);
  if (result.error !== null) return { error: result.error };
  revalidateGroup(groupId);
  return { error: null, added: result.added, alreadyListed: result.alreadyListed };
}

/**
 * Changes one person in a group: their name, email and whether they're a
 * kid. Leave `email` out to keep it, as the page does for an email the owner
 * isn't shown (src/lib/guest-emails.ts). Older app builds also send a
 * family's people as `members`, from when a family was one entry; each
 * person is their own entry now, so it's ignored.
 */
export async function updateGroupMember(
  groupId: string,
  memberId: string,
  input: { name: string; email?: string | null; kid?: boolean; members?: unknown },
): Promise<Result> {
  const access = await requireGroupOwner(groupId);
  if (access.error !== null) return { error: access.error };
  const members = await getGroupMembers(groupId);
  const member = members.find((m) => m.id === memberId);
  if (!member) return { error: "That person isn't in this group anymore." };

  // Not cut to length here: checkPeople says when it's too long.
  const name = typeof input?.name === "string" ? input.name.replace(/\s+/g, " ").trim() : "";
  const keepEmail = input?.email === undefined;
  const email = keepEmail
    ? member.email
    : typeof input.email === "string" && input.email.trim()
      ? input.email.trim().toLowerCase()
      : null;
  const problem = checkPeople([{ name, email }]);
  if (problem) return { error: problem };
  const others = new Set(members.filter((m) => m.id !== memberId && m.email).map((m) => m.email!.trim().toLowerCase()));
  if (email && others.has(email)) return { error: "That email is already in this group." };

  const { error } = await supabaseAdmin
    .from("group_members")
    .update({
      name,
      email,
      // The account link came with the old address, so a new one drops it.
      ...(keepEmail || email === member.email ? {} : { profile_id: null }),
      ...(typeof input?.kid === "boolean" ? { is_kid: input.kid } : {}),
    })
    .eq("id", memberId)
    .eq("group_id", groupId);
  if (error) {
    return { error: error.code === "23505" ? "That email is already in this group." : "That wasn't saved. Try again." };
  }
  revalidateGroup(groupId);
  revalidatePath("/dashboard/following");
  return { error: null };
}

/** Adds people to someone's family in a group. Someone on their own becomes a family. */
export async function addToGroupFamily(
  groupId: string,
  memberId: string,
  people: MemberInput[],
): Promise<Result<{ added: number }>> {
  const access = await requireGroupOwner(groupId);
  if (access.error !== null) return { error: access.error };
  const members = await getGroupMembers(groupId);
  const member = members.find((m) => m.id === memberId);
  if (!member) return { error: "That person isn't in this group anymore." };
  const householdId = member.household_id ?? member.id;
  const typed = (Array.isArray(people) ? people : [])
    .map((p) => ({
      name: cleanPersonName(p?.name),
      email: typeof p?.email === "string" && p.email.trim() ? p.email.trim().toLowerCase() : null,
      kid: p?.kid === true,
    }))
    .filter((p) => p.name);
  if (typed.length === 0) return { error: "Add a name for each person." };
  const problem = checkPeople(typed);
  if (problem) return { error: problem };
  const family = members.filter((m) => householdKey(m) === householdId || m.id === memberId);
  if (family.length + typed.length > MAX_FAMILY) return { error: `A family can have up to ${MAX_FAMILY} people.` };
  const taken = new Set(members.map((m) => m.email?.toLowerCase()).filter(Boolean));
  for (const p of typed) {
    if (p.email && taken.has(p.email)) return { error: `${p.email} is already in this group.` };
    if (p.email) taken.add(p.email);
  }
  if (!member.household_id) await supabaseAdmin.from("group_members").update({ household_id: householdId }).eq("id", memberId);
  const { error } = await supabaseAdmin.from("group_members").insert(
    typed.map((p) => ({ group_id: groupId, name: p.name, email: p.email, is_kid: p.kid, household_id: householdId })),
  );
  if (error) return { error: "They weren't added. Try again." };
  revalidateGroup(groupId);
  return { error: null, added: typed.length };
}

/** Puts people in a group in one family. Someone already in a family brings it along. */
export async function combineGroupMembers(groupId: string, memberIds: string[]): Promise<Result> {
  const access = await requireGroupOwner(groupId);
  if (access.error !== null) return { error: access.error };
  const members = await getGroupMembers(groupId);
  const picked = members.filter((m) => Array.isArray(memberIds) && memberIds.includes(m.id));
  const plan = planCombine(
    picked.map((m) => ({ ...m, rsvp_status: "pending" })),
    members.map((m) => ({ ...m, rsvp_status: "pending" })),
  );
  if (plan.error !== null) return { error: plan.error };
  const { error } = await supabaseAdmin
    .from("group_members")
    .update({ household_id: plan.householdId })
    .eq("group_id", groupId)
    .in("id", plan.ids);
  if (error) return { error: "That wasn't saved. Try again." };
  revalidateGroup(groupId);
  return { error: null };
}

/** Takes someone out of their family in a group. A family left with one person is someone on their own again. */
export async function leaveGroupFamily(groupId: string, memberId: string): Promise<Result> {
  const access = await requireGroupOwner(groupId);
  if (access.error !== null) return { error: access.error };
  const members = await getGroupMembers(groupId);
  const member = members.find((m) => m.id === memberId);
  if (!member?.household_id) return { error: null };
  await supabaseAdmin.from("group_members").update({ household_id: null }).eq("id", memberId);
  const rest = members.filter((m) => m.id !== memberId && m.household_id === member.household_id);
  if (rest.length === 1) await supabaseAdmin.from("group_members").update({ household_id: null }).eq("id", rest[0].id);
  revalidateGroup(groupId);
  return { error: null };
}

export async function removeGroupMember(groupId: string, memberId: string): Promise<Result> {
  const access = await requireGroupOwner(groupId);
  if (access.error !== null) return { error: access.error };
  const { error } = await supabaseAdmin.from("group_members").delete().eq("id", memberId).eq("group_id", groupId);
  if (error) return { error: "That person wasn't removed. Try again." };
  revalidateGroup(groupId);
  revalidatePath("/dashboard/following");
  return { error: null };
}

/**
 * Which of the owner's groups a list is shared with. People in those groups
 * who have an account see the list on their Following page, and on the
 * owner's profile when it's listed there, even when it's private. Only the
 * list's owner can choose, and only their own groups.
 */
export async function setRegistryGroups(registryId: string, groupIds: string[]): Promise<Result> {
  const { user, error: authError } = await requireAccount();
  if (authError || !user) return { error: authError ?? "You need an account to do this." };
  const { data: registry } = await supabaseAdmin
    .from("registries")
    .select("id, owner_id, is_private")
    .eq("id", registryId)
    .maybeSingle();
  if (!registry || registry.owner_id !== user.id) return { error: "Only the list's owner can share it with groups." };
  if (registry.is_private && groupIds.length > 0) return { error: "Private lists can't be shared with groups." };

  const wanted = [...new Set(groupIds)];
  if (wanted.length > 0) {
    const { data: owned } = await supabaseAdmin.from("groups").select("id").eq("owner_id", user.id).in("id", wanted);
    if ((owned || []).length !== wanted.length) return { error: "You can only share with your own groups." };
  }

  const { data: current } = await supabaseAdmin.from("registry_groups").select("group_id").eq("registry_id", registryId);
  const now = new Set((current || []).map((row) => row.group_id as string));
  const toRemove = [...now].filter((id) => !wanted.includes(id));
  const toAdd = wanted.filter((id) => !now.has(id));

  if (toRemove.length > 0) {
    const { error } = await supabaseAdmin
      .from("registry_groups")
      .delete()
      .eq("registry_id", registryId)
      .in("group_id", toRemove);
    if (error) return { error: "That wasn't saved. Try again." };
  }
  if (toAdd.length > 0) {
    const { error } = await supabaseAdmin
      .from("registry_groups")
      .insert(toAdd.map((groupId) => ({ registry_id: registryId, group_id: groupId, shared_by: user.id })));
    if (error) return { error: "That wasn't saved. Try again." };
  }
  revalidatePath(`/dashboard/registry/${registryId}/settings`);
  for (const id of [...toAdd, ...toRemove]) revalidatePath(`/dashboard/groups/${id}`);
  revalidatePath("/dashboard/following");
  return { error: null };
}

/**
 * For a list's Settings page: the owner's groups, and which ones the list is
 * shared with. The page runs in the browser, which can't read the group
 * tables, so it asks here. Only the list's owner gets an answer.
 */
export async function getRegistryGroupChoices(
  registryId: string,
): Promise<Result<{ groups: GroupSummary[]; sharedWith: string[] }>> {
  const { user, error: authError } = await requireAccount();
  if (authError || !user) return { error: authError ?? "You need an account to do this." };
  const { data: registry } = await supabaseAdmin
    .from("registries")
    .select("owner_id")
    .eq("id", registryId)
    .maybeSingle();
  if (!registry || registry.owner_id !== user.id) return { error: "Only the list's owner can share it with groups." };
  const [groups, sharedWith] = await Promise.all([listGroupsForOwner(user.id), listRegistryGroupIds(registryId)]);
  return { error: null, groups, sharedWith };
}
