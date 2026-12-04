// A family's invitation on the host's guest screen: the people on it, and
// who's going. The website's HouseholdMembersEditor and HouseholdPicker
// (src/components/household-members-editor.tsx, household-picker.tsx), with
// the same rules (src/lib/households.ts).

import { Pressable, View } from "react-native";

import { MAX_MEMBERS, MAX_MEMBER_NAME_LENGTH, type HouseholdMember } from "@shared/households";

import { Icon } from "@/components/icon";
import { Button, Chip, Field, haptic, IconButton, Text } from "@/components/ui";
import { spacing, useTheme } from "@/lib/theme";

/** A person being typed in: `key` for React, `id` once they're saved on the guest. */
export interface MemberDraft {
  key: string;
  id?: string;
  name: string;
  kid: boolean;
}

let draftKey = 0;
export function memberDraft(name = "", kid = false, id?: string): MemberDraft {
  draftKey += 1;
  return { key: `d${draftKey}`, id, name, kid };
}

/** The people on the invitation: a name each, whether they're a kid, and buttons to add more. */
export function FamilyMembersEditor({ members, onChange }: { members: MemberDraft[]; onChange: (members: MemberDraft[]) => void }) {
  const full = members.length >= MAX_MEMBERS;
  const change = (key: string, patch: Partial<MemberDraft>) => onChange(members.map((m) => (m.key === key ? { ...m, ...patch } : m)));
  return (
    <View style={{ gap: spacing.sm }}>
      <Text variant="footnote" tone="secondary" style={{ fontWeight: "600" }}>
        People on this invitation
      </Text>
      {members.map((member, index) => (
        <View key={member.key} style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <View style={{ flex: 1 }}>
            <Field
              accessibilityLabel={`Person ${index + 1} name`}
              placeholder={member.kid ? "Kid's name" : "Name"}
              value={member.name}
              onChangeText={(name) => change(member.key, { name })}
              autoCapitalize="words"
              maxLength={MAX_MEMBER_NAME_LENGTH}
            />
          </View>
          <Chip label="Kid" selected={member.kid} onPress={() => change(member.key, { kid: !member.kid })} />
          <IconButton
            icon="close"
            size={18}
            accessibilityLabel={`Remove ${member.name.trim() || `person ${index + 1}`}`}
            onPress={() => onChange(members.filter((m) => m.key !== member.key))}
          />
        </View>
      ))}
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
