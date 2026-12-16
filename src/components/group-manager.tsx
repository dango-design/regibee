"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarHeart, Gift, Loader2, Pencil, Trash2, UserMinus, UserPlus, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDeleteDialog } from "@/components/confirm-delete-dialog";
import { RowActionsMenu } from "@/components/row-actions-menu";
import { useUnsavedChangesWarning } from "@/components/unsaved-changes-warning";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/base/input/input";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { TextArea } from "@/components/base/textarea/textarea";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { GuestRowsForm } from "@/components/guest-rows-form";
import {
  HouseholdMembersEditor,
  memberDraft,
  membersToSend,
  type MemberDraft,
} from "@/components/household-members-editor";
import { MAY_HAVE_SAVED, answerFrom } from "@/lib/action-answer";
import {
  addGroupMembers,
  deleteGroup,
  removeGroupMember,
  renameGroup,
  updateGroupMember,
  addToGroupFamily,
  leaveGroupFamily,
} from "@/lib/actions/groups";
import { startGroupExchange } from "@/lib/actions/events";
import { deletePhrase } from "@/lib/delete-confirmation";
import { EXCHANGE_KINDS, formatShortEventDate, isEmail, parseGuestList, type ExchangeKind } from "@/lib/events";
import { emailLabel } from "@/lib/guest-emails";
import { familiesTogether, familyOf, householdKey, householdName, type MemberInput } from "@/lib/households";
import { groupExchanges, memberCountLabel, type GroupEvent, type GroupMember, type Person } from "@/lib/groups";
import { initialsFor } from "@/lib/initials";
import { cx } from "@/lib/utils/cx";

type ActionResult = { error: string | null };

type GroupPageMember = Pick<GroupMember, "id" | "name" | "email"> & {
  email_hidden?: boolean;
  household_id?: string | null;
  is_kid?: boolean;
};

export interface GroupManagerActions {
  rename: (groupId: string, name: string) => Promise<ActionResult>;
  remove: (groupId: string) => Promise<ActionResult>;
  addMembers: (groupId: string, people: Person[]) => Promise<ActionResult & { added?: number; alreadyListed?: number }>;
  removeMember: (groupId: string, memberId: string) => Promise<ActionResult>;
  updateMember: (
    groupId: string,
    memberId: string,
    input: { name: string; email?: string | null; kid?: boolean },
  ) => Promise<ActionResult>;
  /** Adds people to someone's family in the group. */
  addToFamily: (groupId: string, memberId: string, people: MemberInput[]) => Promise<ActionResult & { added?: number }>;
  /** Takes someone out of their family. */
  leaveFamily: (groupId: string, memberId: string) => Promise<ActionResult>;
  startExchange: (groupId: string, kind?: ExchangeKind) => Promise<ActionResult & { id?: string }>;
}

const DEFAULT_ACTIONS: GroupManagerActions = {
  rename: renameGroup,
  remove: deleteGroup,
  addMembers: addGroupMembers,
  removeMember: removeGroupMember,
  updateMember: updateGroupMember,
  addToFamily: addToGroupFamily,
  leaveFamily: leaveGroupFamily,
  startExchange: startGroupExchange,
};

export interface GroupManagerProps {
  group: { id: string; name: string };
  /**
   * Each person, with their family (src/lib/households.ts). email_hidden:
   * someone added from a follow whose email the owner isn't shown
   * (src/lib/guest-emails.ts).
   */
  members: GroupPageMember[];
  events: GroupEvent[];
  /** The owner's lists shared with this group. */
  sharedLists: { id: string; slug: string; title: string }[];
  /** Stories pass stand-ins. */
  actions?: Partial<GroupManagerActions>;
  /**
   * For the support pages: everything shows, but nothing on the page can be
   * clicked or changed. The support page links the group's events and lists
   * on its own.
   */
  readOnly?: boolean;
}

/**
 * A group's page: its people, its gift exchanges and events, and the lists
 * shared with it (src/lib/groups.ts). Only the group's owner sees it.
 */
export function GroupManager({ group, members, events, sharedLists, actions: overrides, readOnly }: GroupManagerProps) {
  const router = useRouter();
  const actions = { ...DEFAULT_ACTIONS, ...overrides };
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(group.name);
  // Someone typed in the add form and not added yet.
  const [typing, setTyping] = useState(false);
  const [editing, setEditing] = useState<GroupPageMember | null>(null);
  const [pasting, setPasting] = useState(false);
  const [pasted, setPasted] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [removingMember, setRemovingMember] = useState<GroupPageMember | null>(null);
  // How a group's first exchange works. Later ones copy the last.
  const [kind, setKind] = useState<ExchangeKind>("draw");

  const pastePreview = useMemo(() => parseGuestList(pasted), [pasted]);

  // A new name, or a person typed or pasted but not added yet. Leaving with
  // one asks first: by a link, the Back button, a reload or closing the tab.
  // `leave` moves on to another page after an action (see the hook).
  const unsaved =
    !readOnly &&
    ((renaming && name.trim() !== group.name) || typing || Boolean(pasted.trim()));
  const { warning: leaveWarning, leave } = useUnsavedChangesWarning(unsaved);
  const { current, last: lastExchange } = groupExchanges(events);

  const run = async <T extends ActionResult>(key: string, action: () => Promise<T>): Promise<T | null> => {
    setBusy(key);
    setError("");
    const result = await answerFrom(action());
    setBusy(null);
    if (result.error) {
      setError(result.error);
      return null;
    }
    return result as T;
  };

  const saveName = async (event: React.FormEvent) => {
    event.preventDefault();
    if (await run("rename", () => actions.rename(group.id, name))) {
      setRenaming(false);
      router.refresh();
    }
  };

  const add = async (people: Person[]) => {
    const result = await run("add", () => answerFrom(actions.addMembers(group.id, people), MAY_HAVE_SAVED));
    if (!result) return false;
    const added = result.added ?? people.length;
    const skipped = result.alreadyListed ?? 0;
    toast.success(
      `${added === 1 ? "Added 1 person" : `Added ${added} people`}${skipped ? `. ${skipped} already in the group.` : ""}`,
    );
    router.refresh();
    return true;
  };

  const addPasted = async () => {
    if (pastePreview.guests.length === 0) {
      setError("Paste one person per line, like: Glinda Upland, glinda@example.com");
      return;
    }
    if (await add(pastePreview.guests)) {
      setPasted("");
      setPasting(false);
    }
  };

  const startExchange = async () => {
    const result = await run("exchange", () =>
      answerFrom(actions.startExchange(group.id, lastExchange ? undefined : kind), MAY_HAVE_SAVED),
    );
    if (result?.id) leave(`/dashboard/events/${result.id}`);
  };

  const removeGroup = async () => {
    if (await run("delete", () => actions.remove(group.id))) {
      toast.success(`Deleted “${group.name}”`);
      leave("/dashboard/events");
    }
  };

  return (
    <div className="flex flex-col gap-6" inert={readOnly}>
      <div>
        {renaming ? (
          <form onSubmit={saveName} className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <Input label="Group name" value={name} onChange={setName} maxLength={80} className="sm:max-w-sm" autoFocus />
            <div className="flex gap-2">
              <Button type="submit" disabled={busy !== null} className="h-10">
                {busy === "rename" ? "Saving…" : "Save"}
              </Button>
              <Button
                type="button"
                variant="outline"
                className="h-10"
                onClick={() => {
                  setRenaming(false);
                  setName(group.name);
                }}
              >
                Cancel
              </Button>
            </div>
          </form>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-3xl font-bold">{group.name}</h1>
            {/* Renaming and deleting are rare, so they wait in one "…" menu
                beside the name, as an event's page does. Delete still asks first. */}
            <RowActionsMenu
              label="More actions for the group"
              actions={[
                { id: "rename", label: "Rename group", icon: Pencil },
                { id: "delete", label: "Delete group", icon: Trash2, destructive: true },
              ]}
              onAction={(id) => (id === "rename" ? setRenaming(true) : setConfirmDelete(true))}
            />
          </div>
        )}
        <p className="mt-1 text-tertiary">
          {memberCountLabel(members.length)}
        </p>
      </div>

      {error && (
        <p role="alert" className="rounded-xl bg-error-secondary p-3 text-sm text-error-primary">
          {error}
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Card>
          <CardHeader>
            <CardTitle>People</CardTitle>
            <CardDescription>Invite everyone at once from any event&apos;s guest list.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {pasting ? (
              <div className="flex flex-col gap-3">
                <TextArea
                  aria-label="People to add"
                  value={pasted}
                  onChange={setPasted}
                  rows={5}
                  autoCorrect="off"
                  spellCheck="false"
                  placeholder={"Glinda Upland, glinda@example.com\nElphaba Thropp <elphie@example.com>\nNessa Thropp"}
                  hint="One person per line."
                />
                {pasted.trim() && (
                  <p className="text-sm text-tertiary">
                    {pastePreview.guests.length === 1 ? "1 person" : `${pastePreview.guests.length} people`} ready to add
                    {pastePreview.skipped.length > 0 &&
                      `. ${pastePreview.skipped.length === 1 ? "1 line" : `${pastePreview.skipped.length} lines`} couldn't be read`}
                  </p>
                )}
                <div className="flex flex-wrap gap-2">
                  <Button onClick={addPasted} disabled={busy !== null}>
                    <span className="inline-flex items-center gap-1.5">
                      {busy === "add" ? <Loader2 className="size-4 animate-spin" /> : <UserPlus className="size-4" />}
                      Add people
                    </span>
                  </Button>
                  <Button variant="outline" onClick={() => setPasting(false)}>
                    Add one at a time
                  </Button>
                </div>
              </div>
            ) : (
              <GuestRowsForm
                noun="person"
                adding={busy === "add"}
                onAdd={add}
                onInvalid={setError}
                onDirtyChange={setTyping}
              />
            )}
            {!pasting && (
              <button
                type="button"
                onClick={() => setPasting(true)}
                className="self-start text-sm font-medium text-brand-tertiary hover:underline max-sm:min-h-11"
              >
                Paste a list
              </button>
            )}

            {members.length === 0 ? (
              <p className="text-sm text-tertiary">Nobody in this group yet.</p>
            ) : (
              <ul className="divide-y divide-secondary rounded-xl border border-secondary">
                {familiesTogether(members).map((member, index, ordered) => {
                  const family = member.household_id ? familyOf(member, members) : [member];
                  const startsFamily = family.length >= 2 && ordered.findIndex((m) => householdKey(m) === householdKey(member)) === index;
                  return (
                  <li key={member.id} className="flex flex-col">
                    {startsFamily && (
                      <span className="flex items-center gap-1.5 bg-secondary_subtle px-3 pt-2 pb-1 text-xs font-medium text-tertiary">
                        <Users aria-hidden="true" className="size-3.5" />
                        {householdName(family)}
                      </span>
                    )}
                  <div className={cx("flex items-center gap-3 px-3 py-2", family.length >= 2 && "pl-6")}>
                    <span
                      aria-hidden="true"
                      className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand-primary text-xs font-semibold text-brand-secondary"
                    >
                      {initialsFor(member.name)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5 text-sm font-medium text-primary">
                        <span className="truncate">{member.name}</span>
                        {member.is_kid && <span className="rounded-full bg-secondary px-1.5 text-xs font-medium text-tertiary">Child</span>}
                      </span>
                      <span className="block truncate text-xs text-tertiary">{emailLabel(member)}</span>
                    </span>
                    {/* In a menu, not a button on every row, so nobody is
                        removed by a stray click, and it asks first. */}
                    <RowActionsMenu
                      label={`More actions for ${member.name}`}
                      disabled={busy !== null}
                      actions={[
                        { id: "edit", label: "Edit", icon: Pencil },
                        { id: "remove", label: "Remove from group", icon: UserMinus, destructive: true },
                      ]}
                      onAction={async (id) => {
                        if (id === "edit") {
                          setEditing(member);
                          return;
                        }
                        setRemovingMember(member);
                      }}
                    />
                  </div>
                  </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>

        <aside className="flex flex-col gap-4">
          <Card className="py-0">
            <CardContent className="flex flex-col gap-3 p-4">
              <div className="flex items-start gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-mint-100 dark:bg-mint-500/15">
                  <Gift aria-hidden="true" className="size-4.5 text-mint-800 dark:text-mint-300" />
                </span>
                <div className="min-w-0">
                  <p className="font-medium text-primary">Gift exchange</p>
                  {(current || lastExchange) && (
                    <p className="text-sm text-tertiary">
                      {current
                        ? "This year's exchange has started."
                        : lastExchange?.exchangeKind === "everyone"
                          ? "Keeps last time's settings."
                          : "Keeps last time's settings. Nobody draws the same person again."}
                    </p>
                  )}
                  {!current && lastExchange && (
                    <p className="mt-1 text-sm">
                      Last time:{" "}
                      <Link href={`/dashboard/events/${lastExchange.id}`} className="font-medium text-brand-tertiary hover:underline">
                        {lastExchange.title}
                      </Link>
                      {lastExchange.event_date && (
                        <span className="text-tertiary"> · {formatShortEventDate(lastExchange.event_date)}</span>
                      )}
                    </p>
                  )}
                </div>
              </div>
              {!current && !lastExchange && (
                <div role="group" aria-label="How gifts work" className="flex flex-col gap-2">
                  {EXCHANGE_KINDS.map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      aria-pressed={kind === option.value}
                      onClick={() => setKind(option.value)}
                      className={cx(
                        "flex cursor-pointer flex-col gap-0.5 rounded-xl border p-3 text-left transition outline-none focus-visible:ring-2 focus-visible:ring-brand-solid",
                        kind === option.value
                          ? "border-brand-solid bg-brand-primary ring-1 ring-brand-solid"
                          : "border-secondary hover:border-primary",
                      )}
                    >
                      <span className="text-sm font-medium text-primary">{option.label}</span>
                      <span className="text-sm text-tertiary">{option.hint}</span>
                    </button>
                  ))}
                </div>
              )}
              {current ? (
                <Button asChild>
                  <Link href={`/dashboard/events/${current.id}`}>Open this year&apos;s exchange</Link>
                </Button>
              ) : (
                <Button onClick={startExchange} disabled={busy !== null || members.length === 0}>
                  {busy === "exchange" ? "Starting…" : lastExchange ? "Start this year's exchange" : "Start a gift exchange"}
                </Button>
              )}
            </CardContent>
          </Card>

          {events.length > 0 && (
            <Card className="py-0">
              <CardContent className="p-4">
                <div className="flex items-start gap-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-blush-50 dark:bg-blush-300/10">
                    <CalendarHeart aria-hidden="true" className="size-4.5 text-blush-700 dark:text-blush-200" />
                  </span>
                  <div className="min-w-0">
                    <p className="font-medium text-primary">Events with this group</p>
                    <ul className="text-sm">
                      {events.map((event) => (
                        <li key={event.id}>
                          <Link href={`/dashboard/events/${event.id}`} className="text-brand-tertiary hover:underline">
                            {event.title}
                          </Link>
                          {event.event_date && (
                            <span className="text-tertiary"> · {formatShortEventDate(event.event_date)}</span>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          <Card className="py-0">
            <CardContent className="p-4">
              <p className="font-medium text-primary">Lists shared with this group</p>
              {sharedLists.length > 0 && (
                <ul className="text-sm">
                  {sharedLists.map((list) => (
                    <li key={list.id}>
                      <Link href={`/dashboard/registry/${list.id}`} className="text-brand-tertiary hover:underline">
                        {list.title}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-1 text-sm text-tertiary">
                {sharedLists.length > 0 ? "" : "None yet. Share a wishlist from its Settings page. "}
                Everyone here with a Regibee account sees the lists you share.
              </p>
            </CardContent>
          </Card>

        </aside>
      </div>
      <ConfirmDeleteDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={`Delete “${group.name}”?`}
        description="Events keep their guests. Shared lists stop being shared with these people. This can't be undone."
        // A group with people in it asks the owner to type a sentence first.
        phrase={members.length > 0 ? deletePhrase("group") : null}
        confirmLabel="Delete group"
        cancelLabel="Keep it"
        working={busy === "delete"}
        error={confirmDelete ? error : ""}
        onConfirm={removeGroup}
      />
      <ConfirmDeleteDialog
        open={removingMember !== null}
        onOpenChange={(open) => !open && setRemovingMember(null)}
        title={`Remove ${removingMember?.name ?? "them"} from the group?`}
        description="Events keep them as guests. Lists you share with the group won't be shared with them."
        phrase={null}
        confirmLabel="Remove"
        working={removingMember !== null && busy === `remove-${removingMember.id}`}
        error={removingMember ? error : ""}
        onConfirm={async () => {
          if (!removingMember) return;
          if (await run(`remove-${removingMember.id}`, () => actions.removeMember(group.id, removingMember.id))) {
            setRemovingMember(null);
            router.refresh();
          }
        }}
      />
      {editing && (
        <GroupMemberDialog
          key={editing.id}
          member={editing}
          family={editing.household_id ? familyOf(editing, members).filter((m) => m.id !== editing.id) : []}
          onAddToFamily={(people) => actions.addToFamily(group.id, editing.id, people)}
          onLeaveFamily={async () => {
            const result = await answerFrom(actions.leaveFamily(group.id, editing.id));
            if (!result.error) {
              setEditing(null);
              router.refresh();
            }
            return result;
          }}
          onClose={() => setEditing(null)}
          onSave={async (input) => {
            const result = await answerFrom(actions.updateMember(group.id, editing.id, input));
            if (result.error) return result;
            setEditing(null);
            toast.success("Saved");
            router.refresh();
            return result;
          }}
        />
      )}
      {leaveWarning}
    </div>
  );
}

/**
 * Edits one person in a group: their name, email and whether they're a kid,
 * and their family: adding people to it, or taking them out of it
 * (src/lib/households.ts). Like the guest dialog on an event.
 */
function GroupMemberDialog({
  member,
  family,
  onClose,
  onSave,
  onAddToFamily,
  onLeaveFamily,
}: {
  member: GroupPageMember;
  /** The rest of their family in the group. */
  family: GroupPageMember[];
  onClose: () => void;
  onSave: (input: { name: string; email?: string | null; kid: boolean }) => Promise<ActionResult>;
  onAddToFamily: (people: MemberInput[]) => Promise<ActionResult>;
  onLeaveFamily: () => Promise<ActionResult>;
}) {
  const [name, setName] = useState(member.name);
  const [email, setEmail] = useState(member.email ?? "");
  const [kid, setKid] = useState(Boolean(member.is_kid));
  const [drafts, setDrafts] = useState<MemberDraft[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirmLeave, setConfirmLeave] = useState(false);

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!name.trim()) {
      setError("Add a name.");
      return;
    }
    if (!member.email_hidden && email.trim() && !isEmail(email.trim())) {
      setError("That email address doesn't look right.");
      return;
    }
    setBusy(true);
    setError("");
    const result = await onSave({
      name: name.trim(),
      // An email the owner isn't shown stays as it is.
      ...(member.email_hidden ? {} : { email: email.trim() || null }),
      kid,
    });
    if (!result.error && membersToSend(drafts).length > 0) {
      const added = await answerFrom(onAddToFamily(membersToSend(drafts)), MAY_HAVE_SAVED);
      if (added.error) {
        setBusy(false);
        setError(added.error);
        return;
      }
    }
    setBusy(false);
    if (result.error) setError(result.error);
  };

  const leave = async () => {
    setBusy(true);
    const result = await onLeaveFamily();
    setBusy(false);
    if (result.error) setError(result.error);
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Edit {member.name}</DialogTitle>
          <DialogDescription className="sr-only">Their name, email and family.</DialogDescription>
        </DialogHeader>
        <form onSubmit={save} noValidate className="flex flex-col gap-4">
          <Input label="Name" value={name} onChange={setName} maxLength={100} autoComplete="off" />
          {member.email_hidden ? (
            <Input label="Email" value={emailLabel(member)} isDisabled hint="Private to them. Invitations still reach it." />
          ) : (
            <Input label="Email (optional)" type="email" value={email} onChange={setEmail} autoComplete="off" />
          )}
          <Checkbox isSelected={kid} onChange={setKid} label="Child" />
          <div className="flex flex-col gap-2">
            <p className="text-sm font-medium text-secondary">Family</p>
            {family.length > 0 && (
              <p className="text-sm text-primary">{family.map((m) => `${m.name}${m.is_kid ? " (child)" : ""}`).join(", ")}</p>
            )}
            {drafts.length > 0 ? (
              <HouseholdMembersEditor members={drafts} onChange={setDrafts} label="Add to their family" />
            ) : (
              <Button type="button" variant="link" size="sm" className="self-start" onClick={() => setDrafts([memberDraft()])}>
                <span className="inline-flex items-center gap-1.5">
                  <Users className="size-4" />
                  {family.length > 0 ? "Add someone to their family" : "Add family members"}
                </span>
              </Button>
            )}
            {family.length > 0 &&
              (confirmLeave ? (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm text-secondary">Take {member.name} out of the family?</span>
                  <Button type="button" variant="outline" size="sm" onClick={leave} disabled={busy}>
                    Take out
                  </Button>
                  <Button type="button" variant="ghost" size="sm" onClick={() => setConfirmLeave(false)}>
                    Keep
                  </Button>
                </div>
              ) : (
                <Button type="button" variant="link" size="sm" className="self-start" onClick={() => setConfirmLeave(true)}>
                  Take out of the family
                </Button>
              ))}
          </div>
          {error && (
            <p role="alert" className="text-sm text-error-primary">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? "Saving…" : "Save"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
