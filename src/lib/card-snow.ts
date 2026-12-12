// The snow settled along the top of an invitation's card (the "snow" choice
// in COVER_MOTIONS, src/lib/event-design.ts), as an SVG path. The website and
// the phone app draw the same one (@shared/card-snow). No imports.

export interface CardTop {
  width: number;
  /** How far the top corners reach across and down: 0 for square corners, half the width for an arch. */
  cornerX: number;
  cornerY: number;
  /** An arch holds snow only along its crown. */
  arch?: boolean;
}

/** How far below the card's highest point its top edge is, `x` from the left. */
function topEdge(x: number, { width, cornerX, cornerY }: CardTop): number {
  const fromSide = Math.min(x, width - x);
  if (!cornerX || fromSide >= cornerX) return 0;
  return cornerY - cornerY * Math.sqrt(Math.max(0, 1 - ((cornerX - fromSide) / cornerX) ** 2));
}

// Uneven heaps that are the same every time, so the snow doesn't jump when it's drawn again.
const heap = (i: number) => 4 + ((i * 0.618 + 0.3) % 1) * 11;

/** The outline of the snow, with the card's highest point `above` down from the drawing's top. */
export function cardSnowPath(card: CardTop, above: number): string {
  const { width } = card;
  const heaps = Math.max(2, Math.round(width / 24));
  const top: string[] = [];
  const bottom: string[] = [];
  for (let x = 3; x <= width - 3; x += 3) {
    const at = (x / width) * heaps;
    const i = Math.floor(at);
    const ease = (1 - Math.cos((at - i) * Math.PI)) / 2;
    const crown = card.arch ? Math.max(0, 1 - Math.abs(x / width - 0.5) * 2.15) : 1;
    // Thin at both ends.
    const ends = Math.min(1, x / 40, (width - x) / 40);
    const depth = (heap(i) * (1 - ease) + heap(i + 1) * ease) * crown;
    const edge = topEdge(x, card) + above;
    top.push(`${x},${(edge - (2 + depth * 0.45) * ends).toFixed(1)}`);
    bottom.unshift(`${x},${(edge + (1 + depth) * ends).toFixed(1)}`);
  }
  return `M${top.join("L")}L${bottom.join("L")}Z`;
}
