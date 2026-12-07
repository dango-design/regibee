// A family's invitation on the host's guest screen: the people on it, each
// one's own email, and who's going. The website's HouseholdMembersEditor and
// HouseholdPicker (src/components/household-members-editor.tsx,
// household-picker.tsx), with the same rules (src/lib/households.ts,
// src/lib/family-emails.ts).

import { Alert, Pressable, View } from "react-native";

import { MAX_MEMBERS, MAX_MEMBER_NAME_LENGTH, type HouseholdMember } from "@shared/households";
import { MEMBER_EMAIL_LABELS, type HostMember, type MemberEmailState } from "@shared/family-emails";

import { Icon } from "@/components/icon";
import { Button, Chip, Field, haptic, IconButton, Text } from "@/components/ui";
import { spacing, useTheme } from "@/lib/theme";

/** A person being typed in: `key` for React, `id` once they're saved on the guest. */
export interface MemberDraft {
  key: string;
  id?: string;
  name: string;
  kid: boolean;
  /** Their own email address, or "" (src/lib/family-emails.ts). */
  email: string;
  /** How their saved address is doing, until the host changes it. */
  emailState?: MemberEmailState | null;
}

let draftKey = 0;
export function memberDraft(name = "", kid = false, id?: string, email = "", emailState: MemberEmailState | null = null): MemberDraft {
  draftKey += 1;
  return { key: `d${draftKey}`, id, name, kid, email, emailState };
}

/** A saved person as a draft, with their own address. */
export function draftFromMember(member: HostMember): MemberDraft {
  return memberDraft(member.name, Boolean(member.kid), member.id, member.email ?? "", member.email_state ?? null);
}

/** The people as the server takes them, each with their own address or null. */
export function membersToSend(drafts: MemberDraft[]): { id?: string; name: string; kid: boolean; email: string | null }[] {
  return drafts
    .filter((d) => d.name.trim())
    .map((d) => ({ id: d.id, name: d.name.trim(), kid: d.kid, email: d.email.trim().toLowerCase() || null }));
}

/**
 * The people on the invitation: a name each, whether they're a kid, their own
 * email if they want a copy, and buttons to add more.
 */
export function FamilyMembersEditor({
  members,
  onChange,
  focusFirst = false,
  label = "People on this invitation",
}: {
  members: MemberDraft[];
  onChange: (members: MemberDraft[]) => void;
  /** Put the cursor in the first person's name, for a family the host just started. */
  focusFirst?: boolean;
  label?: string;
}) {
  const theme = useTheme();
  const full = members.length >= MAX_MEMBERS;
  const change = (key: string, patch: Partial<MemberDraft>) => onChange(members.map((m) => (m.key === key ? { ...m, ...patch } : m)));
  const remove = (key: string) => onChange(members.filter((m) => m.key !== key));
  // Like the website, a person already saved on the invitation (with an id)
  // asks first. Someone just typed in goes at once.
  const confirmRemove = (member: MemberDraft) => {
    if (!member.id) {
      remove(member.key);
      return;
    }
    Alert.alert(`Remove ${member.name.trim() || "this person"} from the invitation?`, undefined, [
      { text: "Keep", style: "cancel" },
      { text: "Remove", style: "destructive", onPress: () => remove(member.key) },
    ]);
  };
  return (
    <View style={{ gap: spacing.sm }}>
      <Text variant="footnote" tone="secondary" style={{ fontWeight: "600" }}>
        {label}
      </Text>
      {members.map((member, index) => (
        <View key={member.key} style={{ gap: spacing.xs }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
            <View style={{ flex: 1 }}>
              <Field
                accessibilityLabel={`Person ${index + 1} name`}
                placeholder={member.kid ? "Kid's name" : "Name"}
                value={member.name}
                onChangeText={(name) => change(member.key, { name })}
                autoFocus={focusFirst && index === 0}
                autoCapitalize="words"
                maxLength={MAX_MEMBER_NAME_LENGTH}
              />
            </View>
            <Chip label="Kid" selected={member.kid} onPress={() => change(member.key, { kid: !member.kid })} />
            <IconButton
              icon="close"
              size={18}
              accessibilityLabel={`Remove ${member.name.trim() || `person ${index + 1}`}`}
              onPress={() => confirmRemove(member)}
            />
          </View>
          <Field
            accessibilityLabel={`Person ${index + 1} email`}
            placeholder="Their own email (optional)"
            value={member.email}
            // A new address hasn't been sent anything yet.
            onChangeText={(email) => change(member.key, { email, emailState: null })}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            textContentType="emailAddress"
            maxLength={254}
          />
          {member.emailState ? (
            <Text
              variant="footnote"
              style={{
                color:
                  member.emailState === "bounced" || member.emailState === "stopped"
                    ? theme.danger
                    : member.emailState === "opened"
                      ? theme.success
                      : theme.textTertiary,
              }}
            >
              {MEMBER_EMAIL_LABELS[member.emailState]}
            </Text>
          ) : null}
        </View>
      ))}
      {members.some((m) => m.email.trim()) ? (
        <Text variant="footnote" tone="tertiary">
          Each of these gets a copy of every email to the family.
        </Text>
      ) : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
        <Button title="Add a person" icon="personAdd" size="small" variant="secondary" disabled={full} onPress={() => onChange([...members, memberDraft()])} />
        <Button title="Add a kid" icon="add" size="small" variant="secondary" disabled={full} onPress={() => onChange([...members, memberDraft("", true)])} />
      </View>
    </View>
  );
}

/** "Who's coming?": a box for each person on the invitation. */
export function FamilyPicker({
  members,
  going,
  onChange,
}: {
  members: HouseholdMember[];
  going: string[];
  onChange: (going: string[]) => void;
}) {
  const theme = useTheme();
  return (
    <View style={{ gap: spacing.xs }}>
      <Text variant="footnote" tone="secondary" style={{ fontWeight: "600" }}>
        Who&apos;s coming?
      </Text>
      {members.map((member) => {
        const on = going.includes(member.id);
        return (
          <Pressable
            key={member.id}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: on }}
            accessibilityLabel={member.kid ? `${member.name}, kid` : member.name}
            onPress={() => {
              haptic();
              const next = new Set(going);
              if (on) next.delete(member.id);
              else next.add(member.id);
              onChange(members.filter((m) => next.has(m.id)).map((m) => m.id));
            }}
            style={{ flexDirection: "row", gap: spacing.sm, alignItems: "center", minHeight: 44 }}
          >
            <Icon name={on ? "checkbox" : "checkboxEmpty"} size={22} color={on ? theme.tint : theme.textTertiary} />
            <Text variant="callout" style={{ flex: 1 }}>
              {member.name}
            </Text>
            {member.kid ? (
              <Text variant="footnote" tone="tertiary">
                Kid
              </Text>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}
