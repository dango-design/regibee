// "On your lists" on Home: what happened lately on the person's lists and the
// events they host, newest first, as rows in one card. Gifts, items a
// co-manager added, suggestions, and RSVPs. The sentences come from
// homeUpdateText (src/lib/home-feed.ts), which the website uses too.

import { router } from "expo-router";
import { Fragment } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import type { DashboardUpdate } from "@shared/dashboard-page-types";
import { homeUpdateText, plainText, timeAgo } from "@shared/home-feed";

import { HomeSection } from "@/components/home/home-section";
import { UpdateText } from "@/components/home/update-text";
import { Icon, type IconName } from "@/components/icon";
import { ProfileAvatar } from "@/components/profile-avatar";
import { Divider, Text } from "@/components/ui";
import { radius, spacing, useTheme, type Theme } from "@/lib/theme";

const LEAD = 36;

function open(update: DashboardUpdate) {
  if (update.kind === "rsvps") {
    router.push({ pathname: "/events/[eventId]", params: { eventId: update.targetId } });
  } else {
    router.push({ pathname: "/registry/[id]", params: { id: update.targetId } });
  }
}

/** The icon and its colors for each kind of update. "items" shows the co-manager's face instead. */
function leadIcon(kind: DashboardUpdate["kind"], theme: Theme): { icon: IconName; fill: string; ink: string } {
  switch (kind) {
    case "gifts":
      return { icon: "gift", fill: theme.successSoft, ink: theme.success };
    case "suggestions":
      return { icon: "inbox", fill: theme.accentSoft, ink: theme.onAccentSoft };
    case "rsvps":
      return { icon: "calendar", fill: theme.tintSoft, ink: theme.tint };
    default:
      return { icon: "add", fill: theme.surfaceAlt, ink: theme.textSecondary };
  }
}

export function ListUpdates({ updates, now }: { updates: DashboardUpdate[]; now: Date }) {
  const theme = useTheme();
  if (updates.length === 0) return null;
  return (
    <HomeSection title="On your lists">
      <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        {updates.map((update, index) => {
          const parts = homeUpdateText(update);
          const when = timeAgo(update.at, now);
          const lead = leadIcon(update.kind, theme);
          return (
            <Fragment key={update.id}>
              {index > 0 ? <Divider inset={spacing.lg + LEAD + spacing.md} /> : null}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${plainText(parts)}. ${when}`}
                onPress={() => open(update)}
                style={({ pressed }) => [styles.row, { backgroundColor: pressed ? theme.surfaceAlt : "transparent" }]}
              >
                {update.kind === "items" ? (
                  <ProfileAvatar name={update.name ?? "A co-manager"} photoUrl={update.photoUrl} size={LEAD} />
                ) : (
                  <View style={[styles.lead, { backgroundColor: lead.fill }]}>
                    <Icon name={lead.icon} size={17} color={lead.ink} />
                  </View>
                )}
                <View style={{ flex: 1, gap: 2 }}>
                  <UpdateText parts={parts} />
                  <Text variant="footnote" tone="tertiary">
                    {when}
                  </Text>
                </View>
                <Icon name="chevronRight" size={14} color={theme.textTertiary} />
              </Pressable>
            </Fragment>
          );
        })}
      </View>
    </HomeSection>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, overflow: "hidden" },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    minHeight: 56,
  },
  lead: { width: LEAD, height: LEAD, borderRadius: LEAD / 2, alignItems: "center", justifyContent: "center" },
});
