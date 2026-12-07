// The invitation's look, shared by the invitation designer
// (invitation-designer.tsx) and the event form: the three values the form
// keeps for it, whether the host has picked anything yet, and a small picture
// of the invitation's top for the form's Invitation section.
// The website's invitation-design-field.tsx holds the same.
//
// The preview draws the band as the invitation does (InvitationHero in
// src/components/invitation/details.tsx): the pattern in white over the color.

import { StyleSheet, View } from "react-native";

import { normalizeThemeColor } from "@shared/event-colors";
import { bandIcon, DEFAULT_EVENT_PATTERN, DEFAULT_TITLE_FONT, eventBackdrop, eventPattern, type EventDesign } from "@shared/event-design";
import type { EventType } from "@shared/events";

import { Icon } from "@/components/icon";
import { BandCard, backdropFor } from "@/components/invitation/band-card";
import { useInvitationColors } from "@/components/invitation/colors";
import { eventIconName } from "@/components/invitation/event-icon";
import { SectionSurfaceProvider, useSectionBox } from "@/components/invitation/section-surface";
import { Text } from "@/components/ui";
import { radius, spacing, useTheme } from "@/lib/theme";
import { titleFontStyle } from "@/lib/title-fonts";

export interface InvitationDesign {
  /** The band's color: "" for the occasion's, or "#rrggbb". */
  color: string;
  /** A pattern id from src/lib/list-headers.ts. */
  pattern: string;
  /** A font id from src/lib/event-design.ts. */
  font: string;
}

/** Nothing picked yet: the occasion's color, dots and the app's font, and none of the rest. */
export function isDefaultDesign(value: InvitationDesign, design: EventDesign) {
  return (
    !normalizeThemeColor(value.color) &&
    (value.pattern || DEFAULT_EVENT_PATTERN) === DEFAULT_EVENT_PATTERN &&
    (value.font || DEFAULT_TITLE_FONT) === DEFAULT_TITLE_FONT &&
    design.backdrop === "none" &&
    design.shape === "rounded" &&
    design.frame === "none" &&
    design.bodyFont === DEFAULT_TITLE_FONT &&
    design.countdown &&
    !design.icon &&
    design.sectionLayout === "cards" &&
    design.sectionOpacity === 55 &&
    design.sectionBorder === "light" &&
    !design.accent
  );
}

/** One section with placeholder lines, in the host's look, for the preview. */
function PreviewSection({ widths }: { widths: `${number}%`[] }) {
  const theme = useTheme();
  const box = useSectionBox();
  return (
    <View style={[{ gap: 6 }, box, { padding: spacing.md }]}>
      {widths.map((width) => (
        <View key={width} style={{ height: 6, width, borderRadius: 3, backgroundColor: theme.border }} />
      ))}
    </View>
  );
}

/**
 * The invitation's top in the host's look: the band with its icon and the
 * event's name, on the background with two sections when there is one. The
 * event form shows it beside its "Design invitation" button.
 */
export function InvitationTopPreview({
  eventType,
  title,
  value,
  design,
}: {
  eventType: EventType;
  title: string;
  value: InvitationDesign;
  design: EventDesign;
}) {
  const theme = useTheme();
  const colors = useInvitationColors(value.color, eventType);
  const backdrop = backdropFor(eventBackdrop(design, value.color, eventType), theme.dark);
  const iconId = bandIcon(design, eventType);
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel="Preview of the invitation's top"
      style={backdrop ? { backgroundColor: backdrop, padding: spacing.lg, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: theme.border } : null}
    >
      <BandCard
        fill={colors.fill}
        ink={colors.ink}
        patternId={eventPattern(value.pattern).id}
        shape={design.shape}
        frame={design.frame}
        style={styles.preview}
      >
        {iconId ? (
          <View style={[styles.previewIcon, { backgroundColor: theme.surface }]}>
            <Icon name={eventIconName(iconId)} size={20} color={colors.ink} />
          </View>
        ) : null}
        <Text variant="title" numberOfLines={2} style={[{ textAlign: "center" }, titleFontStyle(value.font)]}>
          {title.trim() || "Your event"}
        </Text>
      </BandCard>
      {backdrop ? (
        <View style={{ marginTop: spacing.md }}>
          <SectionSurfaceProvider design={design} gap={spacing.sm}>
            <PreviewSection widths={["66%", "50%"]} />
            <PreviewSection widths={["50%", "75%"]} />
          </SectionSurfaceProvider>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  preview: {
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.xl,
    paddingHorizontal: spacing.lg,
  },
  previewIcon: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
});
