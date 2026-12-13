// The colors of an event's cover, and of the emails a host sends about it
// (eventInvitationHtml in src/lib/email-templates.ts). The picture on top of
// the email is drawn from coverColors too (src/app/api/event-card), so the
// email and its picture match.
//
// Only relative imports, so its test runs on plain Node.

import { backdropColors, contrast, markOn, mix, normalizeThemeColor, readableOn, themeColors } from "./event-colors.ts";
import {
  TINT_COLORS,
  accentColor,
  eventBackdrop,
  eventDesign,
  hasColoredCover,
  invitationScene,
} from "./event-design.ts";
import type { EmailColors } from "./email-font.ts";
import { occasionFor, type OccasionId, type OccasionTint } from "./occasions.ts";

/** The ink that goes with each occasion's color (TINT_COLORS), from src/styles/theme.css. */
const TINT_INKS: Record<OccasionTint, string> = {
  blush: "#99383e",
  sunshine: "#8a6e08",
  mint: "#01614d",
  teal: "#004659",
};

/** The cover's fill and ink: the host's color, or the occasion's when they picked none. */
export function coverColors(themeColor: string | null | undefined, eventType: string): { fill: string; ink: string } {
  const color = normalizeThemeColor(themeColor);
  if (color) return themeColors(color);
  const { tint } = occasionFor(eventType as OccasionId);
  return { fill: TINT_COLORS[tint], ink: TINT_INKS[tint] };
}

/** What the colors come from, as the event has them. */
export interface EmailColorsEvent {
  theme_color?: string | null;
  event_type: string;
  image_url?: string | null;
  design?: unknown;
}

/**
 * The email's colors, following the invitation: the scene's color when the
 * name sits on a scene with no card, or else the cover's. A photo hides the
 * cover, so then the accent leads if there is one. The page behind the card
 * is the invitation's background, and the button its accent, when the host
 * picked them.
 *
 * Every text color passes WCAG AA (4.5:1) on what's behind it, whatever the
 * host picks: the button's words are white or near-black, and links are
 * darkened until they read on white and on the tint.
 */
export function eventEmailColors(event: EmailColorsEvent): EmailColors {
  const design = eventDesign(event.design);
  const accent = accentColor(design);
  const scene = design.cover === "none" ? invitationScene(design) : null;
  const hidden = !scene && !hasColoredCover(design, event.image_url) ? accent : null;
  const cover = coverColors(scene?.color ?? hidden ?? event.theme_color, event.event_type);

  const backdrop = scene ? null : eventBackdrop(design, event.theme_color, event.event_type, event.image_url);
  const tint = (backdrop ?? backdropColors(cover.fill)).light;
  const link = readableOn(cover.ink, ["#ffffff", tint]);
  const onButton = markOn(accent ?? link);
  const button = accent ? readableOn(accent, [onButton]) : link;
  return {
    link,
    button,
    onButton,
    buttonBorder: contrast(button, "#ffffff") < 3 ? link : null,
    tint,
    // A nearly white color would leave the card with no edge.
    border: contrast(cover.fill, "#ffffff") < 1.1 ? mix("#ffffff", link, 0.2) : cover.fill,
  };
}
