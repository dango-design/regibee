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
import { getGroupEmailRows, replaceGroupMemberEmails } from "@/lib/family-emails-server";
import { memberEmailProblem, withoutFamilyEmail } from "@/lib/family-emails";
import { cleanMembers, isHousehold, membersToStore, storedMembers } from "@/lib/households";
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

/**
 * What the browser sent, without an account link: only the server sets
 * those. A family keeps its people, each with their own address if they have
 * one (src/lib/households.ts, src/lib/family-emails.ts).
 */
function typedPeople(people: Person[]): { people: Person[] } | { error: string } {
  const out: Person[] = [];
  for (const person of Array.isArray(people) ? people : []) {
    const name = typeof person?.name === "string" ? person.name : "";
    const email = typeof person?.email === "string" && person.email.trim() ? person.email.trim().toLowerCase() : null;
    const cleaned = cleanMembers(Array.isArray(person?.members) ? person.members : null);
    if ("error" in cleaned) return { error: cleaned.error };
    const members = withoutFamilyEmail(cleaned.members, email);
    const problem = memberEmailProblem(members, email, new Set(), "in this group");
    if (problem) return { error: problem };
    out.push({ name, email, ...(isHousehold(members) ? { members } : {}) });
  }
  return { people: out };
}

/** "New group": makes a group with these people in it. Returns the new group's id. */
export async function createGroup(name: string, people: Person[] = []): Promise<Result<{ id: string }>> {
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
 * Adds people to a group, skipping anyone already in it. A person with two
 * or more people in `members` is a family, kept together.
 */
export async function addGroupMembers(
  groupId: string,
  people: Person[],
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
 * Changes one person in a group: their name, email, and for a family its
 * people and each one's own address. Leave `email` out to keep it, as the
 * page does for an email the owner isn't shown (src/lib/guest-emails.ts).
 * Leave `members` out to keep the family as it is; an empty list makes them
 * one person again.
 */
export async function updateGroupMember(
  groupId: string,
  memberId: string,
  input: { name: string; email?: string | null; members?: unknown },
): Promise<Result> {
  const access = await requireGroupOwner(groupId);
  if (access.error !== null) return { error: access.error };
  const [members, familyRows] = await Promise.all([getGroupMembers(groupId), getGroupEmailRows(groupId)]);
  const member = members.find((m) => m.id === memberId);
  if (!member) return { error: "That person isn't in this group anymore." };

  const name = typeof input?.name === "string" ? input.name.trim() : "";
  const keepEmail = input?.email === undefined;
  const email = keepEmail
    ? member.email
    : typeof input.email === "string" && input.email.trim()
      ? input.email.trim().toLowerCase()
      : null;
  const problem = checkPeople([{ name, email }]);
  if (problem) return { error: problem };

  // Every other address in the group: other people's and their families'.
  const others = new Set<string>([
    ...members.filter((m) => m.id !== memberId && m.email).map((m) => m.email!.trim().toLowerCase()),
    ...familyRows.filter((row) => row.group_member_id !== memberId).map((row) => row.email),
  ]);
  if (email && others.has(email)) return { error: "That email is already in this group." };

  const saved = storedMembers(member.members);
  let people = saved.map(({ going: _going, ...m }) => {
    const row = familyRows.find((r) => r.group_member_id === memberId && r.member_id === m.id);
    return row ? { ...m, email: row.email } : m;
  });
  if (input?.members !== undefined) {
    const cleaned = cleanMembers(Array.isArray(input.members) ? input.members : null, saved);
    if ("error" in cleaned) return { error: cleaned.error };
    people = cleaned.members.map(({ going: _going, ...m }) => m);
  }
  people = withoutFamilyEmail(people, email);
  const emailProblem = memberEmailProblem(people, email, others, "in this group");
  if (emailProblem) return { error: emailProblem };

  const { error } = await supabaseAdmin
    .from("group_members")
    .update({
      name,
      email,
      // The account link came with the old address, so a new one drops it.
      ...(keepEmail || email === member.email ? {} : { profile_id: null }),
      members: isHousehold(people) ? membersToStore(people) : null,
    })
    .eq("id", memberId)
    .eq("group_id", groupId);
  if (error) {
    return { error: error.code === "23505" ? "That email is already in this group." : "That wasn't saved. Try again." };
  }
  const emails = await replaceGroupMemberEmails(groupId, memberId, email, isHousehold(people) ? people : []);
  if (emails.error) return { error: emails.error };
  revalidateGroup(groupId);
  revalidatePath("/dashboard/following");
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
