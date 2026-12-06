// The host's accent color (design.accent in src/lib/event-design.ts), for
// buttons deep inside the invitation, such as the RSVP form's Send RSVP.
// InvitationBody provides it; a button reads it with useAccentButton and
// passes the result to Button's colors. Outside an invitation with an
// accent, it's undefined and the button keeps its own look. The website
// does the same with accentScope and ACCENT_BUTTON (src/lib/invitation-style.ts).

import { createContext, useContext } from "react";

import { accentColors } from "@shared/event-colors";

const AccentContext = createContext<string | null>(null);

export const AccentProvider = AccentContext.Provider;

/** Colors for a primary button in the host's accent, or undefined for the app's own. */
export function useAccentButton(): { bg: string; fg: string; border: string } | undefined {
  const accent = useContext(AccentContext);
  if (!accent) return undefined;
  const { solid, onSolid } = accentColors(accent);
  return { bg: solid, fg: onSolid, border: solid };
}
