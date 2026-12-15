// The designer's preview pane, for what's drawn inside it: the invitation
// scrolls in it, so it stands in for a guest's screen. InvitationStudio
// (src/components/event/invitation-studio.tsx) provides it. On the
// invitation's own screen there is none.

import { createContext, useContext, type ReactNode } from "react";
import type { ViewInstance } from "react-native";

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PreviewPane {
  /** Scrolls so this shows in the middle of the pane, or jumps there. */
  show: (view: ViewInstance | null, animated?: boolean) => void;
  /** Where the pane is in the window. */
  measure: () => Promise<Box | null>;
  /** Draws something over the pane that stays put as the preview scrolls, or null to take it away. */
  cover: (over: ReactNode) => void;
}

export const PreviewPaneContext = createContext<PreviewPane | null>(null);

export function usePreviewPane(): PreviewPane | null {
  return useContext(PreviewPaneContext);
}

/** Where a view is in the window, or null when it isn't drawn. */
export function boxOf(view: ViewInstance | null): Promise<Box | null> {
  return new Promise((resolve) => {
    if (!view) resolve(null);
    else view.measureInWindow((x, y, width, height) => resolve({ x, y, width, height }));
  });
}
