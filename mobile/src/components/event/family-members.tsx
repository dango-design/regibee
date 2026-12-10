// A family's people on the host's add guests form: a name each, whether
// they're a kid and their own email. Each becomes a guest of their own
// (src/lib/households.ts). The website's HouseholdMembersEditor
// (src/components/household-members-editor.tsx).

import { Alert, View } from "react-native";

import { MAX_FAMILY as MAX_MEMBERS, MAX_PERSON_NAME_LENGTH as MAX_MEMBER_NAME_LENGTH } from "@shared/households";

import { Button, Chip, Field, IconButton, Text } from "@/components/ui";
import { spacing } from "@/lib/theme";

/** A person being typed in: `key` for React, `id` once they're saved on the guest. */
export interface MemberDraft {
  key: string;
  id?: string;
  name: string;
  kid: boolean;
  /** Their own email address, or "". */
  email: string;
}

let draftKey = 0;
export function memberDraft(name = "", kid = false, id?: string, email = ""): MemberDraft {
  draftKey += 1;
  return { key: `d${draftKey}`, id, name, kid, email };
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
                placeholder={member.kid ? "Child's name" : "Name"}
                value={member.name}
                onChangeText={(name) => change(member.key, { name })}
                autoFocus={focusFirst && index === 0}
                autoCapitalize="words"
                maxLength={MAX_MEMBER_NAME_LENGTH}
              />
            </View>
            <Chip label="Child" selected={member.kid} onPress={() => change(member.key, { kid: !member.kid })} />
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
            onChangeText={(email) => change(member.key, { email })}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            textContentType="emailAddress"
            maxLength={254}
          />
        </View>
      ))}
      {members.some((m) => m.email.trim()) ? (
        <Text variant="footnote" tone="tertiary">
          Each gets their own invitation updates.
        </Text>
      ) : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
        <Button title="Add a person" icon="personAdd" size="small" variant="secondary" disabled={full} onPress={() => onChange([...members, memberDraft()])} />
        <Button title="Add a child" icon="add" size="small" variant="secondary" disabled={full} onPress={() => onChange([...members, memberDraft("", true)])} />
      </View>
    </View>
  );
}
