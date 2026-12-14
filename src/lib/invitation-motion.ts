// The CSS for what moves on an invitation: the openings (OPENINGS in
// src/lib/event-design.ts), which play once, and the cover's small movements
// (COVER_MOTIONS), which keep going. EventInvitation puts it in the page only
// when the invitation uses one. It's kept here, not in globals.css, so
// changing it doesn't re-capture every story.
//
// An opening is plain CSS from the first paint, with no JavaScript, so the
// title never shows and then hides again. Every rule sits inside
// `prefers-reduced-motion: no-preference`: anyone else sees the finished
// invitation at once. OPENING_SEEN_SCRIPT does the same for a guest who has
// seen it before.

export const INVITATION_MOTION_CSS = `
@property --opening-frame { syntax: "<angle>"; inherits: false; initial-value: 360deg; }
@property --opening-bloom { syntax: "<percentage>"; inherits: false; initial-value: 150%; }
.opening-only { display: none; }
.cover-foil .title-word { background: linear-gradient(105deg, var(--foil) 0 38%, var(--foil-shine) 50%, var(--foil) 62% 100%) 100% 0 / 260% 100%; -webkit-background-clip: text; background-clip: text; color: transparent; text-shadow: none; padding: 0.08em 0.04em; margin: -0.08em -0.04em; }
.cover-foil { --foil: #7a5518; --foil-shine: #d9ab52; }
.cover-foil.foil-light { --foil: #e8c377; --foil-shine: #fff6da; }
@media (prefers-color-scheme: dark) { html:not(.light-mode) .cover-foil { --foil: #e8c377; --foil-shine: #fff6da; } }
html.dark-mode .cover-foil { --foil: #e8c377; --foil-shine: #fff6da; }
.title-word { display: inline-block; }

@media (prefers-reduced-motion: no-preference) {
  @keyframes opening-up { from { opacity: 0; transform: translateY(16px); } }
  @keyframes opening-fade { from { opacity: 0; } }
  @keyframes opening-wipe { from { -webkit-mask-position: 100% 0; mask-position: 100% 0; } to { -webkit-mask-position: 0 0; mask-position: 0 0; } }
  @keyframes opening-settle { from { opacity: 0; transform: translateY(34px) scale(0.97); filter: blur(5px); } }
  @keyframes opening-grow { from { transform: scale(0.9); opacity: 0; } 60% { transform: scale(1.02); } }
  @keyframes opening-frame { from { --opening-frame: 0deg; } to { --opening-frame: 360deg; } }
  @keyframes opening-bloom { from { --opening-bloom: 0%; } to { --opening-bloom: 150%; } }
  @keyframes opening-sweep { from { transform: translateX(-130%); } to { transform: translateX(130%); } }
  @keyframes opening-lid { 0% { transform: none; } 80% { opacity: 1; } 100% { transform: rotateY(-104deg); opacity: 0; visibility: hidden; } }
  @keyframes opening-card { 0%, 34% { transform: translateY(13%) scale(0.8); clip-path: inset(0 0 26% 0); animation-timing-function: cubic-bezier(0.4, 0, 0.3, 1); } 62% { clip-path: inset(0); } 78% { transform: translateY(-3%) scale(0.94); } 100% { transform: none; clip-path: inset(0); } }
  @keyframes opening-flap { 0%, 10% { transform: none; z-index: 4; } 22% { z-index: 4; } 23% { z-index: 0; } 34% { transform: rotateX(178deg); z-index: 0; opacity: 1; animation-timing-function: cubic-bezier(0.5, 0, 0.6, 1); } 76% { transform: translateY(190%) rotateX(178deg); opacity: 1; z-index: 0; } 90%, 100% { transform: translateY(225%) rotateX(178deg); opacity: 0; z-index: 0; visibility: hidden; } }
  @keyframes opening-pocket { 0%, 34% { opacity: 1; transform: none; animation-timing-function: cubic-bezier(0.5, 0, 0.6, 1); } 76% { opacity: 1; transform: translateY(106%); } 90%, 100% { opacity: 0; transform: translateY(126%); visibility: hidden; } }
  @keyframes opening-seal { 0%, 7% { opacity: 1; transform: none; } 17%, 100% { opacity: 0; transform: scale(1.3); visibility: hidden; } }

  .opening-only { display: grid; }
  .opening-words .title-word, .opening-words .opening-part { animation: opening-up 0.75s cubic-bezier(0.2, 0.7, 0.2, 1) both; animation-delay: calc(var(--n) * 0.14s + 0.25s); }
  .opening-write .title-word { -webkit-mask: linear-gradient(90deg, #000 45%, transparent 55%) 0 0 / 220% 100%; mask: linear-gradient(90deg, #000 45%, transparent 55%) 0 0 / 220% 100%; animation: opening-wipe 0.8s cubic-bezier(0.45, 0.1, 0.4, 1) both; animation-delay: calc(var(--n) * 0.45s - 0.2s); padding: 0.1em 0.12em; margin: -0.1em -0.12em; }
  .opening-write .opening-part { animation: opening-fade 0.8s both; animation-delay: calc(var(--n) * 0.45s); }
  .opening-settle .opening-card { animation: opening-settle 1.3s 1s cubic-bezier(0.2, 0.7, 0.2, 1) both; }
  .opening-settle-after { animation: opening-settle 1.2s 1.6s cubic-bezier(0.2, 0.7, 0.2, 1) both; }
  .opening-puff .opening-card { animation: opening-grow 0.8s 0.1s cubic-bezier(0.3, 0.9, 0.4, 1) both; }
  .opening-frame .opening-line { -webkit-mask: conic-gradient(#000 var(--opening-frame), transparent 0); mask: conic-gradient(#000 var(--opening-frame), transparent 0); animation: opening-frame 1.7s cubic-bezier(0.5, 0.1, 0.3, 1) both; }
  .opening-frame .opening-words-box { animation: opening-fade 0.9s 1.1s both; }
  .opening-bloom .opening-pattern { -webkit-mask: radial-gradient(circle at 50% 36%, #000 calc(var(--opening-bloom) - 18%), transparent var(--opening-bloom)); mask: radial-gradient(circle at 50% 36%, #000 calc(var(--opening-bloom) - 18%), transparent var(--opening-bloom)); animation: opening-bloom 1.9s 0.2s cubic-bezier(0.3, 0.3, 0.4, 1) both; }
  .opening-bloom .opening-words-box { animation: opening-up 0.8s 0.3s both; }
  .opening-sweep .opening-shine { display: block; background: linear-gradient(112deg, transparent 32%, rgb(255 255 255 / 0.75) 50%, transparent 68%); transform: translateX(-130%); animation: opening-sweep 1.5s 0.5s cubic-bezier(0.4, 0.1, 0.4, 1) both; }
  .opening-fold .opening-lid { transform-origin: 0 50%; backface-visibility: hidden; animation: opening-lid 1.9s 0.35s cubic-bezier(0.5, 0.05, 0.3, 1) both; }
  .opening-envelope .opening-card { z-index: 1; transform-origin: 50% 60%; animation: opening-card 2.7s both; }
  .opening-envelope .opening-flap { z-index: 4; clip-path: polygon(0 0, 100% 0, 50% 100%); transform-origin: 50% 0; animation: opening-flap 2.7s both; }
  .opening-envelope .opening-pocket { animation: opening-pocket 2.7s both; }
  .opening-envelope .opening-pocket-front { z-index: 3; clip-path: polygon(0 0, 50% 54%, 100% 0, 100% 100%, 0 100%); }
  .opening-envelope .opening-seal { z-index: 5; animation: opening-seal 2.7s both; }

  @keyframes cover-foil { from { background-position: 100% 0; } 45%, to { background-position: 0 0; } }
  @keyframes cover-drift { to { background-position: var(--tile) var(--tile); } }
  @keyframes cover-turn { to { transform: rotate(360deg); } }
  @keyframes cover-beat { 0%, 55%, 100% { transform: none; } 12% { transform: scale(1.17); } 24% { transform: scale(1); } 34% { transform: scale(1.09); } }
  @keyframes cover-sway { 0%, 100% { transform: rotate(-7deg); } 50% { transform: rotate(7deg); } }
  @keyframes cover-twinkle { 0%, 60%, 100% { transform: scale(0); opacity: 0; } 30% { transform: scale(1) rotate(40deg); opacity: 1; } }
  /* The foil shines as soon as the title shows. --foil-wait is how long that takes with each opening. */
  .cover-foil .title-word { animation: cover-foil 7s ease-in-out infinite; animation-delay: calc(var(--foil-wait, 0s) + (var(--n) - 1) * 0.14s); }
  .opening-words { --foil-wait: 0.5s; }
  .opening-settle { --foil-wait: 1.5s; }
  .opening-puff { --foil-wait: 0.3s; }
  .opening-frame { --foil-wait: 1.4s; }
  .opening-bloom { --foil-wait: 0.5s; }
  .opening-fold { --foil-wait: 1.2s; }
  .opening-envelope { --foil-wait: 1.9s; }
  .opening-words .cover-foil .title-word, .opening-words.cover-foil .title-word { animation: opening-up 0.75s cubic-bezier(0.2, 0.7, 0.2, 1) both, cover-foil 7s ease-in-out infinite; animation-delay: calc(var(--n) * 0.14s + 0.25s), calc(var(--foil-wait) + (var(--n) - 1) * 0.14s); }
  .opening-write .cover-foil .title-word, .opening-write.cover-foil .title-word { animation: opening-wipe 0.8s cubic-bezier(0.45, 0.1, 0.4, 1) both, cover-foil 7s ease-in-out infinite; animation-delay: calc(var(--n) * 0.45s - 0.2s), calc(var(--n) * 0.45s); }
  .cover-drift .opening-pattern { animation: cover-drift 26s linear infinite; }
  .cover-icon .icon-turn { animation: cover-turn 14s linear infinite; }
  .cover-icon .icon-beat { animation: cover-beat 2.6s ease-in-out infinite; }
  .cover-icon .icon-sway { transform-origin: 50% 90%; animation: cover-sway 3.6s ease-in-out infinite; }
  .cover-star { clip-path: polygon(50% 0, 58% 42%, 100% 50%, 58% 58%, 50% 100%, 42% 58%, 0 50%, 42% 42%); animation: cover-twinkle 8.5s ease-in-out infinite both; }

  /* Seen before: straight to the finished invitation. */
  html.opening-seen .opening-only { display: none; }
  html.opening-seen .opening-card, html.opening-seen .opening-part, html.opening-seen .opening-settle-after, html.opening-seen .opening-line, html.opening-seen .opening-words-box { animation: none; }
  html.opening-seen [class*="opening-"] .title-word { animation: none; -webkit-mask: none; mask: none; }
  html.opening-seen .cover-foil .title-word { animation: cover-foil 7s ease-in-out infinite; animation-delay: calc((var(--n) - 1) * 0.14s); }
  html.opening-seen .opening-bloom .opening-pattern { animation: none; }
}
@media (prefers-reduced-motion: reduce) { .cover-star { display: none; } }
`;

/** How the icon moves: snowflakes and suns turn, hearts beat, and the rest sway. */
export function iconMotion(icon: string | null): string {
  if (icon === "snowflake" || icon === "sun" || icon === "star") return "icon-turn";
  if (icon === "heart" || icon === "ring" || icon === "baby") return "icon-beat";
  return "icon-sway";
}

/** Where the twinkles show on the card, in percent from the left and the top. */
export const TWINKLES: [number, number][] = [
  [16, 20],
  [82, 30],
  [24, 78],
  [74, 84],
  [50, 10],
];

const SEEN_KEY = "regibee_opened";
/** How many invitations the browser remembers, newest first. */
const SEEN_LIMIT = 30;

// Runs in the page before the cover is drawn. It must use nothing from
// outside itself, since the page gets a copy of its text.
function markOpeningSeen(key: string, limit: number, slug: string) {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key) || "[]");
    const seen = Array.isArray(saved) ? saved.filter((item) => typeof item === "string") : [];
    if (seen.indexOf(slug) >= 0) document.documentElement.classList.add("opening-seen");
    else localStorage.setItem(key, JSON.stringify([slug].concat(seen).slice(0, limit)));
  } catch {
    // No storage, or something else saved there: the opening plays again.
  }
}

/**
 * A script for just before the cover. It remembers, in this browser only,
 * which invitations a guest has opened, so each one's opening plays once.
 */
export function openingSeenScript(slug: string): string {
  // "<" is escaped so the slug can't end the script tag.
  const args = [SEEN_KEY, SEEN_LIMIT, slug].map((value) => JSON.stringify(value).replace(/</g, "\\u003c"));
  return `(${markOpeningSeen.toString()})(${args.join(",")})`;
}
