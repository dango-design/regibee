// How big to draw an event's name on its picture (EventPicture, on the website
// and in the app), so the whole name fits a picture of any size, down to the
// small squares on Home. No imports, so the app can share it.

/** The most lines a name is drawn on. */
const MAX_LINES = 5;

/** How wide a letter is on average, as a share of the font's size. Capitals count too, so these run a little wide. */
const LETTER_WIDTH: Record<string, number> = {
  modern: 0.56,
  classic: 0.56,
  script: 0.46,
  playful: 0.55,
  typewriter: 0.56,
  elegant: 0.5,
  poster: 0.42,
  handwritten: 0.46,
};

/** The phone's own fonts (mobile/src/lib/title-fonts.ts), where they're wider than the website's. */
const PHONE_LETTER_WIDTH: Record<string, number> = { ...LETTER_WIDTH, classic: 0.58, script: 0.5, typewriter: 0.62, poster: 0.6, handwritten: 0.52 };

/** The height of a line, as a share of the font's size. */
export const PICTURE_LINE_HEIGHT = 1.12;

export interface PictureWordsFit {
  lines: string[];
  /** The biggest font size that fits, as a share of the width there is for the words. */
  width: number;
  /** The same, as a share of the height there is for them. */
  height: number;
}

/** The title's lines when none is longer than `most` letters. */
function linesAt(words: string[], most: number): string[] {
  const lines: string[] = [];
  for (const word of words) {
    const last = lines.at(-1);
    if (last !== undefined && last.length + 1 + word.length <= most) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  return lines;
}

/**
 * For each number of lines the title can take, how big its letters can be.
 * The best one depends on the picture's shape: a square wants more lines than
 * a wide card.
 */
export function pictureWordsFits(
  title: string,
  font: string | null | undefined,
  widths: Record<string, number> = LETTER_WIDTH,
): PictureWordsFit[] {
  const words = title.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const letter = widths[font ?? "modern"] ?? widths.modern;
  const longest = Math.max(...words.map((word) => word.length));
  const fits: PictureWordsFit[] = [];
  // From one long line to the shortest lines the longest word allows.
  for (let most = words.join(" ").length; most >= longest; most -= 1) {
    const lines = linesAt(words, most);
    if (lines.length > MAX_LINES) break;
    const fit = { lines, width: 1 / (most * letter), height: 1 / (lines.length * PICTURE_LINE_HEIGHT) };
    if (fits.at(-1)?.lines.length === lines.length) fits[fits.length - 1] = fit;
    else fits.push(fit);
  }
  return fits;
}

/**
 * For the app: the font size for a box of a known size, and the lines to draw. It
 * breaks the name there itself, since phones can't balance lines as a browser does.
 */
export function pictureWordsSize(
  title: string,
  font: string | null | undefined,
  box: { width: number; height: number },
  largest: number,
): { size: number; lines: string[] } {
  let best: { size: number; lines: string[] } = { size: 0, lines: [] };
  for (const fit of pictureWordsFits(title, font, PHONE_LETTER_WIDTH)) {
    const size = Math.min(largest, fit.width * box.width, fit.height * box.height);
    // The same size on fewer lines reads better, and those come first.
    if (size > best.size) best = { size, lines: fit.lines };
  }
  return best;
}

/**
 * The same as a CSS font size, for a box whose size only the browser knows.
 * The words sit in a size container (`container-type: size`) and take up
 * `share` of its width and height.
 */
export function pictureWordsCss(
  title: string,
  font: string | null | undefined,
  share: { width: number; height: number },
  largest: number,
): string {
  const sizes = pictureWordsFits(title, font).map(
    (fit) => `min(${(fit.width * share.width * 100).toFixed(2)}cqw, ${(fit.height * share.height * 100).toFixed(2)}cqh)`,
  );
  if (sizes.length === 0) return "0px";
  return `min(${largest}px, max(${sizes.join(", ")}))`;
}
