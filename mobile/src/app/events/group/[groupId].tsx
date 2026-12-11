// A group's page: its people, its gift exchange each year, its events and the
// lists shared with it. The website's GroupManager
// (src/components/group-manager.tsx), from the same loader.
//
// Each person is their own entry. A family's people sit together under the
// family's name (src/lib/households.ts), and a person's Edit changes their
// name, email and Kid, adds people to their family or takes them out of it.

import { router, Stack, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { Alert, Pressable, View } from "react-native";

import { deletePhrase } from "@shared/delete-confirmation";
import { EXCHANGE_KINDS, formatShortEventDate, isEmail, parseGuestList, type ExchangeKind } from "@shared/events";
import type { GroupPageMember } from "@shared/events-page-types";
import { emailLabel } from "@shared/guest-emails";
import { groupExchanges, memberCountLabel } from "@shared/groups";
import { familiesTogether, familyOf, householdKey, householdName } from "@shared/households";

import { ConfirmDelete } from "@/components/confirm-delete";
import { CAN_PICK_CONTACTS, useContactPicker } from "@/components/contact-picker";
import { FamilyMembersEditor, memberDraft, membersToSend, type MemberDraft } from "@/components/event/family-members";
import { GuestRowsFields, useGuestRows } from "@/components/event/guest-rows";
import { HeaderMenu } from "@/components/header-menu";
import { KeyboardScrollView } from "@/components/keyboard";
import { NavRow } from "@/components/nav-row";
import { Button, Card, Divider, ErrorState, Field, haptic, LoadingState, Section, SwitchRow, Text } from "@/components/ui";
import { useUnsavedChangesWarning } from "@/components/unsaved-changes-warning";
import { UpdateFailedNotice, updatingHeader, useUpdateStatus } from "@/components/update-status";
import { errorMessage } from "@/lib/data";
import { useGroupPage, useRunEventAction } from "@/lib/events-data";
import { initials } from "@/lib/format";
import { radius, spacing, useTheme } from "@/lib/theme";
import { pageContent } from "@/lib/layout";

export default function GroupScreen() {
  const { groupId } = useLocalSearchParams<{ groupId: string }>();
  const theme = useTheme();
  const page = useGroupPage(groupId);
  const update = useUpdateStatus(page);
  const { run } = useRunEventAction();
  const [renaming, setRenaming] = useState<string | null>(null);
  const [pasting, setPasting] = useState(false);
  const [pasted, setPasted] = useState("");
  // The add form: a person or a family on each row, as on the website.
  const form = useGuestRows();
  // The person being edited, and what's typed for them.
  const [editing, setEditing] = useState<{ member: GroupPageMember; name: string; email: string; kid: boolean; drafts: MemberDraft[] } | null>(
    null
  );
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ text: string; error: boolean } | null>(null);
  // How a group's first exchange works. Later ones copy the last.
  const [kind, setKind] = useState<ExchangeKind>("draw");
  const pastePreview = useMemo(() => parseGuestList(pasted), [pasted]);
  // A contact goes into the form, to check and add.
  const contacts = useContactPicker(
    (pickedName, pickedEmail) => {
      setPasting(false);
      setNotice(null);
      form.fill(pickedName, pickedEmail, null);
    },
    (text) => setNotice({ text, error: true })
  );
  const data = page.data;
  // Leaving with a new name, a person typed but not added, or an edit not
  // saved asks first, as on the website.
  const unsaved =
    (renaming !== null && !!data && renaming.trim() !== data.group.name) || form.dirty || Boolean(pasted.trim()) || editing !== null;
  const leave = useUnsavedChangesWarning(unsaved);

  if (!data) {
    return page.isError ? <ErrorState message={errorMessage(page.error)} onRetry={() => page.refetch()} /> : <LoadingState />;
  }

  const { group, members, events, sharedLists } = data;
  const { current, last: lastExchange } = groupExchanges(events);

  async function attempt<R>(key: string, work: () => Promise<R>, done?: (result: R) => string | void) {
    setBusy(key);
    setNotice(null);
    try {
      const result = await work();
      haptic("success");
      const text = done?.(result);
      if (text) setNotice({ text, error: false });
      return result;
    } catch (e) {
      setNotice({ text: errorMessage(e), error: true });
      return null;
    } finally {
      setBusy(null);
    }
  }

  async function deleteGroup() {
    setBusy("delete");
    setDeleteError(null);
    try {
      await run("groups.deleteGroup", group.id);
      haptic("success");
      setConfirmingDelete(false);
      leave();
      router.back();
    } catch (e) {
      setDeleteError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  const addedText = (r: { added: number; alreadyListed: number }) =>
    `${r.added === 1 ? "Added 1 person" : `Added ${r.added} people`}${r.alreadyListed ? `. ${r.alreadyListed} already in the group.` : ""}`;

  function addTyped() {
    const people = form.read();
    if (!people) return;
    attempt(
      "add",
      // A contact's phone number is for texting guests; a group doesn't keep it.
      () => run<{ added: number; alreadyListed: number }>("groups.addGroupMembers", group.id, people.map(({ phone: _phone, ...person }) => person)),
      (r) => {
        form.reset();
        return addedText(r);
      }
    );
  }

  function saveEdit() {
    if (!editing) return;
    const { member, name, email, kid, drafts } = editing;
    if (!name.trim()) {
      setNotice({ text: "Add a name.", error: true });
      return;
    }
    if (!member.email_hidden && email.trim() && !isEmail(email.trim())) {
      setNotice({ text: "That email address doesn't look right.", error: true });
      return;
    }
    const typed = membersToSend(drafts).map(({ id: _id, ...person }) => person);
    const badEmail = typed.find((p) => p.email && !isEmail(p.email));
    if (badEmail) {
      setNotice({ text: `${badEmail.name}'s email doesn't look right.`, error: true });
      return;
    }
    attempt(
      `edit-${member.id}`,
      async () => {
        await run("groups.updateGroupMember", group.id, member.id, {
          name: name.trim(),
          // An email the owner isn't shown stays as it is.
          ...(member.email_hidden ? {} : { email: email.trim() || null }),
          kid,
        });
        if (typed.length > 0) await run("groups.addToGroupFamily", group.id, member.id, typed);
      },
      () => {
        setEditing(null);
        return "Saved";
      }
    );
  }

  /** Takes someone out of their family. They stay in the group on their own. */
  function confirmLeave(member: GroupPageMember) {
    Alert.alert(`Take ${member.name} out of the family?`, undefined, [
      { text: "Keep", style: "cancel" },
      {
        text: "Take out",
        style: "destructive",
        onPress: () =>
          attempt(
            `leave-${member.id}`,
            () => run("groups.leaveGroupFamily", group.id, member.id),
            () => {
              setEditing(null);
              return `Took ${member.name} out of the family`;
            }
          ),
      },
    ]);
  }

  function addPasted() {
    if (pastePreview.guests.length === 0) {
      setNotice({ text: "Paste one person per line, like: Glinda Upland, glinda@example.com", error: true });
      return;
    }
    attempt(
      "add",
      () => run<{ added: number; alreadyListed: number }>("groups.addGroupMembers", group.id, pastePreview.guests),
      (r) => {
        setPasted("");
        setPasting(false);
        return addedText(r);
      }
    );
  }

  return (
    <>
      <Stack.Screen options={{ title: group.name, ...updatingHeader(update, theme.textSecondary) }} />
      <KeyboardScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        style={{ backgroundColor: theme.background }}
        contentContainerStyle={pageContent({ padding: spacing.lg, gap: spacing.xl, paddingBottom: 120 })}
      >
        {update === "failed" ? <UpdateFailedNotice onRetry={() => page.refetch()} /> : null}
        {renaming !== null ? (
          <Card>
            <Field label="Rename the group" value={renaming} onChangeText={setRenaming} maxLength={80} autoFocus />
            <View style={{ flexDirection: "row", gap: spacing.sm, justifyContent: "flex-end" }}>
              <Button title="Cancel" size="small" variant="ghost" onPress={() => setRenaming(null)} />
              <Button
                title="Save"
                size="small"
                loading={busy === "rename"}
                disabled={!renaming.trim()}
                onPress={() => attempt("rename", () => run("groups.renameGroup", group.id, renaming.trim()), () => void setRenaming(null))}
              />
            </View>
          </Card>
        ) : (
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
            <Text variant="display" style={{ flex: 1 }}>
              {group.name}
            </Text>
            {/* Renaming and deleting are rare, so they wait in one "…" menu
                beside the name, as on the website. Delete still asks first. */}
            <HeaderMenu
              accessibilityLabel="More actions for the group"
              title={group.name}
              choices={[
                { label: "Rename group", icon: "edit", onPress: () => setRenaming(group.name) },
                {
                  label: "Delete group",
                  icon: "trash",
                  destructive: true,
                  onPress: () => {
                    setDeleteError(null);
                    setConfirmingDelete(true);
                  },
                },
              ]}
            />
          </View>
        )}
        <Text variant="subhead" tone="tertiary" style={{ marginTop: -spacing.md }}>
          {memberCountLabel(members.length)}
        </Text>

        <Card>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <Text variant="headline">People</Text>
            <Button title={pasting ? "Add one at a time" : "Paste a list"} size="small" variant="ghost" onPress={() => setPasting(!pasting)} />
          </View>
          <Text variant="footnote" tone="tertiary">
            Invite everyone at once from any event&apos;s guest list.
          </Text>
          {pasting ? (
            <>
              <Field
                value={pasted}
                onChangeText={setPasted}
                multiline
                accessibilityLabel="People to add"
                placeholder={"Glinda Upland, glinda@example.com\nElphaba Thropp <elphie@example.com>\nNessa Thropp"}
                hint="One person per line."
              />
              {pasted.trim() ? (
                <Text variant="footnote" tone="tertiary">
                  {pastePreview.guests.length === 1 ? "1 person" : `${pastePreview.guests.length} people`} ready to add
                  {pastePreview.skipped.length > 0
                    ? `. ${pastePreview.skipped.length === 1 ? "1 line" : `${pastePreview.skipped.length} lines`} couldn't be read`
                    : ""}
                </Text>
              ) : null}
              <Button title="Add people" size="medium" loading={busy === "add"} onPress={addPasted} />
            </>
          ) : (
            <GuestRowsFields form={form} noun="person" busy={busy === "add"} onSubmit={addTyped}>
              {CAN_PICK_CONTACTS ? (
                <Button
                  title="Add from contacts"
                  icon="contacts"
                  size="small"
                  variant="secondary"
                  disabled={busy === "add"}
                  onPress={contacts.open}
                />
              ) : null}
            </GuestRowsFields>
          )}
          {members.length === 0 ? (
            <Text variant="footnote" tone="tertiary">
              Nobody in this group yet.
            </Text>
          ) : null}
          {familiesTogether(members).map((member, index, ordered) => {
            const family = member.household_id ? familyOf(member, members) : [member];
            const inFamily = family.length >= 2;
            const startsFamily = inFamily && (index === 0 || householdKey(ordered[index - 1]) !== householdKey(member));
            const others = family.filter((m) => m.id !== member.id);
            return (
            <View key={member.id}>
              {index === 0 ? <Divider /> : null}
              {startsFamily ? (
                <Text variant="footnote" tone="secondary" style={{ fontWeight: "600", paddingTop: spacing.sm }}>
                  {householdName(family)}
                </Text>
              ) : null}
              {editing?.member.id === member.id ? (
                <View style={{ gap: spacing.sm, paddingVertical: spacing.sm }}>
                  <Field
                    label="Name"
                    value={editing.name}
                    onChangeText={(value) => setEditing({ ...editing, name: value })}
                    autoCapitalize="words"
                    maxLength={100}
                    autoFocus
                  />
                  {member.email_hidden ? (
                    <Text variant="footnote" tone="tertiary">
                      {emailLabel(member)}. Private to them. Invitations still reach it.
                    </Text>
                  ) : (
                    <Field
                      label="Email (optional)"
                      value={editing.email}
                      onChangeText={(value) => setEditing({ ...editing, email: value })}
                      keyboardType="email-address"
                      autoCapitalize="none"
                      autoCorrect={false}
                    />
                  )}
                  <SwitchRow label="Child" value={editing.kid} onValueChange={(kid) => setEditing({ ...editing, kid })} />
                  {others.length > 0 ? (
                    <Text variant="footnote" tone="secondary">
                      Family: {others.map((m) => `${m.name}${m.is_kid ? " (child)" : ""}`).join(", ")}
                    </Text>
                  ) : null}
                  {editing.drafts.length > 0 ? (
                    <FamilyMembersEditor
                      members={editing.drafts}
                      onChange={(drafts) => setEditing({ ...editing, drafts })}
                      label={others.length > 0 ? "Add to their family" : "Add family members"}
                      focusFirst
                    />
                  ) : (
                    <Button
                      title={others.length > 0 ? "Add someone to their family" : "Add family members"}
                      icon="people"
                      size="small"
                      variant="ghost"
                      style={{ alignSelf: "flex-start" }}
                      onPress={() => setEditing({ ...editing, drafts: [memberDraft()] })}
                    />
                  )}
                  {others.length > 0 ? (
                    <Button
                      title="Take out of the family"
                      size="small"
                      variant="ghost"
                      loading={busy === `leave-${member.id}`}
                      style={{ alignSelf: "flex-start" }}
                      onPress={() => confirmLeave(member)}
                    />
                  ) : null}
                  <View style={{ flexDirection: "row", gap: spacing.sm, justifyContent: "flex-end" }}>
                    <Button title="Cancel" size="small" variant="ghost" onPress={() => setEditing(null)} />
                    <Button title="Save" size="small" loading={busy === `edit-${member.id}`} onPress={saveEdit} />
                  </View>
                </View>
              ) : (
              <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.sm, paddingLeft: inFamily ? spacing.md : 0 }}>
                <View
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 17,
                    backgroundColor: theme.tintSoft,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Text variant="caption" tone="tint" style={{ fontWeight: "700" }}>
                    {initials(member.name)}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text variant="subhead">{member.name}</Text>
                  {member.is_kid ? (
                    <Text variant="caption" tone="secondary">
                      Child
                    </Text>
                  ) : null}
                  {member.email || member.email_hidden ? (
                    <Text variant="caption" tone="tertiary">
                      {emailLabel(member)}
                    </Text>
                  ) : null}
                </View>
                {/* In a menu, not a button on every row, as on the website, and
                    it asks first. Removing someone takes them off the group only:
                    events keep them as guests. */}
                <HeaderMenu
                  size="small"
                  accessibilityLabel={`More actions for ${member.name}`}
                  title={member.name}
                  choices={[
                    {
                      label: "Edit",
                      icon: "edit",
                      onPress: () =>
                        setEditing({
                          member,
                          name: member.name,
                          email: member.email ?? "",
                          kid: Boolean(member.is_kid),
                          drafts: [],
                        }),
                    },
                    {
                      label: "Remove from group",
                      icon: "personRemove",
                      destructive: true,
                      onPress: () =>
                        Alert.alert(
                          `Remove ${member.name} from the group?`,
                          "Events keep them as guests. Lists you share with the group won't be shared with them.",
                          [
                            { text: "Cancel", style: "cancel" },
                            {
                              text: "Remove",
                              style: "destructive",
                              onPress: () => attempt(`remove-${member.id}`, () => run("groups.removeGroupMember", group.id, member.id)),
                            },
                          ]
                        ),
                    },
                  ]}
                />
              </View>
              )}
            </View>
            );
          })}
        </Card>

        {notice ? (
          <Text variant="footnote" tone={notice.error ? "danger" : "success"} accessibilityLiveRegion="polite">
            {notice.text}
          </Text>
        ) : null}

        <Card>
          <Text variant="headline">Gift exchange</Text>
          {current || lastExchange ? (
            <Text variant="footnote" tone="secondary">
              {current
                ? "This year's exchange has started."
                : lastExchange?.exchangeKind === "everyone"
                  ? "Keeps last time's settings."
                  : "Keeps last time's settings. Nobody draws the same person again."}
            </Text>
          ) : null}
          {!current && lastExchange ? (
            <Text variant="footnote" tone="tertiary">
              Last time:{" "}
              <Text
                variant="footnote"
                tone="tint"
                onPress={() => router.push({ pathname: "/events/[eventId]", params: { eventId: lastExchange.id } })}
              >
                {lastExchange.title}
              </Text>
              {lastExchange.event_date ? ` · ${formatShortEventDate(lastExchange.event_date)}` : ""}
            </Text>
          ) : null}
          {!current && !lastExchange ? (
            <View accessibilityLabel="How gifts work" style={{ gap: spacing.sm }}>
              {EXCHANGE_KINDS.map((option) => {
                const selected = kind === option.value;
                return (
                  <Pressable
                    key={option.value}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => {
                      haptic();
                      setKind(option.value);
                    }}
                    style={({ pressed }) => ({
                      gap: 4,
                      padding: spacing.md,
                      borderRadius: radius.lg,
                      borderWidth: selected ? 2 : 1,
                      borderColor: selected ? theme.tint : theme.border,
                      backgroundColor: selected ? theme.tintSoft : theme.surface,
                      opacity: pressed ? 0.8 : 1,
                    })}
                  >
                    <Text variant="callout" style={{ fontWeight: "600" }}>
                      {option.label}
                    </Text>
                    <Text variant="footnote" tone="tertiary">
                      {option.hint}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
          {current ? (
            <Button
              title="Open this year's exchange"
              size="medium"
              onPress={() => router.push({ pathname: "/events/[eventId]", params: { eventId: current.id } })}
            />
          ) : (
            <Button
              title={lastExchange ? "Start this year's exchange" : "Start a gift exchange"}
              size="medium"
              disabled={members.length === 0}
              loading={busy === "exchange"}
              onPress={() =>
                attempt(
                  "exchange",
                  () => run<{ id: string }>("events.startGroupExchange", group.id, lastExchange ? undefined : kind),
                  (r) => void router.push({ pathname: "/events/[eventId]", params: { eventId: r.id } })
                )
              }
            />
          )}
        </Card>

        {events.length > 0 ? (
          <Section title="Events with this group">
            {events.map((event, index) => (
              <View key={event.id}>
                {index > 0 ? <Divider inset={52} /> : null}
                <NavRow
                  icon="party"
                  label={event.title}
                  detail={event.event_date ? formatShortEventDate(event.event_date) : undefined}
                  onPress={() => router.push({ pathname: "/events/[eventId]", params: { eventId: event.id } })}
                />
              </View>
            ))}
          </Section>
        ) : null}

        {sharedLists.length > 0 ? (
          <Section title="Lists shared with this group" footer="Everyone here with a Regibee account sees the lists you share.">
            {sharedLists.map((list, index) => (
              <View key={list.id}>
                {index > 0 ? <Divider inset={52} /> : null}
                {/* The owner's own list: it opens its page in the app, as the website opens its manage page. */}
                <NavRow icon="gift" label={list.title} onPress={() => router.push({ pathname: "/registry/[id]", params: { id: list.id } })} />
              </View>
            ))}
          </Section>
        ) : (
          <View style={{ gap: spacing.xs }}>
            <Text variant="headline">Lists shared with this group</Text>
            <Text variant="footnote" tone="tertiary">
              None yet. Share a wishlist from its Settings page. Everyone here with a Regibee account sees the lists you share.
            </Text>
          </View>
        )}
      </KeyboardScrollView>
      <ConfirmDelete
        visible={confirmingDelete}
        onClose={() => setConfirmingDelete(false)}
        title={`Delete “${group.name}”?`}
        message="Events keep their guests. Shared lists stop being shared with these people. This can't be undone."
        // A group with people in it asks the owner to type a sentence first.
        phrase={members.length > 0 ? deletePhrase("group") : null}
        confirmLabel="Delete group"
        cancelLabel="Keep it"
        working={busy === "delete"}
        error={deleteError}
        onConfirm={deleteGroup}
      />
      {contacts.sheet}
    </>
  );
}
