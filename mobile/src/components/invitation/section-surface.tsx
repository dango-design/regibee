// The sections on a background, in the host's layout, opacity and border
// (SECTION_LAYOUTS and SECTION_BORDERS in src/lib/event-design.ts). The
// website's sectionSurface (src/lib/invitation-style.ts), as a phone screen.
//
// The screen puts SectionSurfaceProvider around the sections. Each section's
// outer box adds useSectionBox() to its style, which on a background swaps
// the section's own fill, border and padding for the host's. Without a
// background it adds nothing, so the sections keep their own look. A new
// section on the invitation needs useSectionBox on its outer box.

import { createContext, useContext } from "react";
import { StyleSheet, View, type ViewStyle } from "react-native";

import { hasSectionSurface, type EventDesign } from "@shared/event-design";

import { radius, spacing, useTheme } from "@/lib/theme";

interface Surface {
  layout: "cards" | "sheet";
  fill: string;
  line: string;
  shadow: string | undefined;
}

const SurfaceContext = createContext<Surface | null>(null);

const SHADOW = "0 1px 3px rgba(16, 24, 40, 0.1), 0 1px 2px rgba(16, 24, 40, 0.06)";

/** "#rrggbb" at an opacity from 0 to 100. */
function withOpacity(hex: string, opacity: number): string {
  const value = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(value.slice(i, i + 2), 16));
  return `rgba(${r}, ${g}, ${b}, ${opacity / 100})`;
}

function useSurface(design: EventDesign): Surface | null {
  const theme = useTheme();
  if (!hasSectionSurface(design)) return null;
  const line =
    design.sectionBorder === "light"
      ? theme.dark
        ? "rgba(255, 255, 255, 0.1)"
        : "rgba(255, 255, 255, 0.8)"
      : design.sectionBorder === "gray"
        ? theme.border
        : "transparent";
  return {
    layout: design.sectionLayout === "sheet" ? "sheet" : "cards",
    fill: withOpacity(theme.surface, design.sectionOpacity),
    line,
    shadow: design.sectionBorder === "shadow" ? SHADOW : undefined,
  };
}

/**
 * Around the sections. On a background with the sheet layout it draws the
 * sheet, with a line between sections; otherwise it lays them out with the
 * screen's gap.
 */
export function SectionSurfaceProvider({
  design,
  gap,
  onLayout,
  children,
}: {
  design: EventDesign;
  gap: number;
  /** Where the sections start, so the screen can scroll to one of them. */
  onLayout?: React.ComponentProps<typeof View>["onLayout"];
  children: React.ReactNode;
}) {
  const surface = useSurface(design);
  if (surface?.layout === "sheet") {
    return (
      <SurfaceContext.Provider value={surface}>
        <View
          onLayout={onLayout}
          style={{
            borderRadius: radius.lg,
            borderWidth: 1,
            borderColor: surface.line,
            backgroundColor: surface.fill,
            boxShadow: surface.shadow,
            overflow: "hidden",
          }}
        >
          {/* Hides the line above the first section. */}
          <View style={{ marginTop: -StyleSheet.hairlineWidth }}>{children}</View>
        </View>
      </SurfaceContext.Provider>
    );
  }
  return (
    <SurfaceContext.Provider value={surface}>
      <View style={{ gap }} onLayout={onLayout}>
        {children}
      </View>
    </SurfaceContext.Provider>
  );
}

/** What a section's outer box adds to its style: the host's look on a background, or nothing. */
export function useSectionBox(): ViewStyle | undefined {
  const theme = useTheme();
  const surface = useContext(SurfaceContext);
  if (!surface) return undefined;
  if (surface.layout === "sheet") {
    return {
      backgroundColor: "transparent",
      borderWidth: 0,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderColor: theme.border,
      borderRadius: 0,
      boxShadow: undefined,
      padding: spacing.lg,
    };
  }
  return {
    backgroundColor: surface.fill,
    borderWidth: 1,
    borderColor: surface.line,
    borderRadius: radius.lg,
    boxShadow: surface.shadow,
    padding: spacing.lg,
  };
}

/** The gap between boxes in a section that holds more than one, like the RSVP: none on a sheet, where lines part them. */
export function useSectionGap(gap: number): number {
  return useContext(SurfaceContext)?.layout === "sheet" ? 0 : gap;
}

/** A section that holds more than one box, like the RSVP, with useSectionGap between them. */
export function SectionGroup({ gap, style, ...props }: React.ComponentProps<typeof View> & { gap: number }) {
  return <View {...props} style={[style, { gap: useSectionGap(gap) }]} />;
}
