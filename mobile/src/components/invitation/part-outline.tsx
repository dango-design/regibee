// The dashed outline on the part of the invitation the host is changing in
// the invitation designer. The designer lists the parts top to bottom
// (invitation-designer.tsx), and its preview outlines the open one. The
// website marks each part with data-invitation-part and outlines it with CSS
// (InvitationPreview's highlight); React Native has no outline, so each part
// is wrapped in PartOutline, which draws a dashed border around it.
//
// Outside the designer's preview there's no provider, and PartOutline draws
// its children alone, so the invitation screen is unchanged.

import { createContext, useContext, type ReactNode } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";

import { radius, useTheme } from "@/lib/theme";

/** The parts of the invitation, top to bottom, then what moves on it, which has no outline. */
export type InvitationPart = "cover" | "title" | "words" | "background" | "sections" | "motion";

/**
 * undefined: not in the designer's preview. null: in the preview, with no
 * part open.
 */
const HighlightContext = createContext<InvitationPart | null | undefined>(undefined);

export function PartHighlightProvider({ part, children }: { part: InvitationPart | null; children: ReactNode }) {
  return <HighlightContext.Provider value={part}>{children}</HighlightContext.Provider>;
}

/** A dashed border, `offset` points outside the box it's drawn in (inside, when negative). */
export function DashedOutline({ offset, cornerRadius = radius.md }: { offset: number; cornerRadius?: number }) {
  const theme = useTheme();
  return (
    <View
      pointerEvents="none"
      style={{
        position: "absolute",
        top: -offset,
        left: -offset,
        right: -offset,
        bottom: -offset,
        borderWidth: 2,
        borderStyle: "dashed",
        borderColor: theme.tint,
        borderRadius: cornerRadius,
      }}
    />
  );
}

/**
 * One part of the invitation. In the designer's preview it's always wrapped
 * in a View, outlined or not, so opening a part doesn't redraw what's inside.
 */
export function PartOutline({
  part,
  offset = 6,
  style,
  children,
}: {
  part: InvitationPart;
  /** How far outside the part the outline sits. */
  offset?: number;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const highlight = useContext(HighlightContext);
  if (highlight === undefined) return <>{children}</>;
  return (
    <View style={style}>
      {children}
      {highlight === part ? <DashedOutline offset={offset} /> : null}
    </View>
  );
}
