// A row in the Messages tab's two lists: an email, who it went to and how it
// went. A tap opens it. The "…" menu sits beside the part that takes the tap,
// not inside it: the system draws the menu, so a tappable row around it would
// take its taps too.

import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { Icon, type IconName } from "@/components/icon";
import { haptic, Text } from "@/components/ui";
import { radius, spacing, useTheme } from "@/lib/theme";

export function EmailCard({
  title,
  icon,
  to,
  detail,
  outcome,
  bad = false,
  error,
  body,
  menu,
  onOpen,
  opens = "Opens the email",
}: {
  title: string;
  icon?: IconName | null;
  /** "Maria, Luis and 3 others" */
  to: string;
  /** "Invitation · Sent Dec 6" */
  detail: string;
  /** How it went, or where it shows now. */
  outcome?: string | null;
  /** Shows the outcome in red. */
  bad?: boolean;
  error?: string | null;
  /** The first lines of a message. */
  body?: string | null;
  menu?: ReactNode;
  /** Left out, the row is only text. */
  onOpen?: () => void;
  /** What a tap does, for screen readers. */
  opens?: string;
}) {
  const theme = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: theme.surfaceAlt }]}>
      <Pressable
        accessibilityRole={onOpen ? "button" : undefined}
        accessibilityHint={onOpen ? opens : undefined}
        disabled={!onOpen}
        onPress={() => {
          haptic();
          onOpen?.();
        }}
        style={({ pressed }) => [styles.text, pressed && { opacity: 0.6 }]}
      >
        <View style={styles.title}>
          {icon ? <Icon name={icon} size={14} color={theme.textTertiary} /> : null}
          <Text variant="subhead" style={{ fontWeight: "600", flexShrink: 1 }}>
            {title}
          </Text>
        </View>
        <Text variant="footnote" tone="secondary">
          To {to}
        </Text>
        <Text variant="caption" tone="tertiary">
          {detail}
          {outcome ? (
            <Text variant="caption" tone={bad ? "danger" : "tertiary"}>
              {" "}
              · {outcome}
            </Text>
          ) : null}
        </Text>
        {error ? (
          <Text variant="caption" tone="danger">
            {error}
          </Text>
        ) : null}
        {body ? (
          <Text variant="footnote" tone="secondary" numberOfLines={4} style={{ marginTop: spacing.xs }}>
            {body}
          </Text>
        ) : null}
      </Pressable>
      {menu ? <View style={styles.menu}>{menu}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: "row", alignItems: "flex-start", borderRadius: radius.md },
  text: { flex: 1, gap: 2, padding: spacing.md },
  title: { flexDirection: "row", alignItems: "center", gap: 6 },
  menu: { paddingTop: spacing.md, paddingRight: spacing.md },
});
