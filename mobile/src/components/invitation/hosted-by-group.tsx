// A name on the invitation's "Hosted by" line that stands for several people,
// such as "the soon-to-be grandparents" (src/lib/shown-hosts.ts). Tapping it
// opens a sheet of them: each opens their profile, with a Follow button for a
// signed-in viewer. The website's HostedByGroup
// (src/components/hosted-by-group.tsx).
//
// The line is text inside text, where a sheet can't go, so the sheet lives in
// HostedByGroups around the invitation and the line opens it with
// useOpenHostedByGroup.

import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import type { LinkedPerson } from "@shared/shown-hosts";

import { ProfileAvatar } from "@/components/profile-avatar";
import { Sheet } from "@/components/sheet";
import { haptic, Text } from "@/components/ui";
import { spacing, useTheme } from "@/lib/theme";

import { GuestFollowButton, openInvitationLink } from "./sections";

type OpenGroup = (name: string, people: LinkedPerson[]) => void;

const GroupContext = createContext<OpenGroup | null>(null);

/** Opens the sheet for a name with several people. Null outside HostedByGroups, such as in the designer's preview. */
export function useOpenHostedByGroup(): OpenGroup | null {
  return useContext(GroupContext);
}

export function HostedByGroups({ children }: { children: ReactNode }) {
  const theme = useTheme();
  // Kept while the sheet slides away, so its rows don't empty first.
  const [group, setGroup] = useState<{ name: string; people: LinkedPerson[] } | null>(null);
  const [visible, setVisible] = useState(false);
  const open = useCallback<OpenGroup>((name, people) => {
    setGroup({ name, people });
    setVisible(true);
  }, []);
  return (
    <GroupContext.Provider value={open}>
      {children}
      <Sheet visible={visible} onClose={() => setVisible(false)} title={group?.name ?? ""}>
        <View style={{ paddingBottom: spacing.md }}>
          {(group?.people ?? []).map((person) => (
            <View key={person.href} style={styles.person}>
              <Pressable
                accessibilityRole="link"
                onPress={() => {
                  haptic();
                  setVisible(false);
                  openInvitationLink(person.href);
                }}
                style={({ pressed }) => [styles.name, { backgroundColor: pressed ? theme.surfaceAlt : "transparent" }]}
              >
                <ProfileAvatar name={person.name} photoUrl={person.photoUrl} size={36} />
                <Text variant="callout" numberOfLines={1} style={{ flex: 1 }}>
                  {person.name}
                </Text>
              </Pressable>
              {person.follow ? <GuestFollowButton name={person.name} follow={person.follow} /> : null}
            </View>
          ))}
        </View>
      </Sheet>
    </GroupContext.Provider>
  );
}

const styles = StyleSheet.create({
  person: { gap: spacing.xs, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
  name: { flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 44, borderRadius: 8 },
});
