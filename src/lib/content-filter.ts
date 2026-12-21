// Words Regibee refuses to save where other people can see them: slurs and
// hate terms, explicit sexual words, and the two strongest swear words. Milder
// swearing is allowed. See "Filtering" in .claude/rules/reports.md.
//
// The server checks every save (src/lib/actions/*), on the website and in the
// phone app, so nothing here runs in a browser or on a phone.

/**
 * One blocked word. `anywhere` words are refused inside longer words too
 * ("motherfucker"); the rest only on their own, with a common ending such as
 * "-s" or "-ing". `spelled` lists other spellings that are only words on their
 * own.
 */
type BlockedWord = { word: string; anywhere?: boolean; endings?: string[]; spelled?: string[] };

const ENDINGS = ["", "s", "es", "ed", "er", "ers", "ing", "in", "y", "ie", "ies"];

const BLOCKED: BlockedWord[] = [
  // The two strongest swear words.
  { word: "fuck", anywhere: true, spelled: ["fuk", "fuc", "fck", "fvck", "phuck", "fukk"] },
  { word: "cunt", anywhere: true },
  // Explicit sexual words.
  { word: "blowjob", anywhere: true },
  { word: "handjob", anywhere: true },
  { word: "rimjob", anywhere: true },
  { word: "cumshot", anywhere: true },
  { word: "gangbang", anywhere: true },
  { word: "bukkake", anywhere: true },
  { word: "deepthroat", anywhere: true },
  { word: "dildo", anywhere: true },
  { word: "buttplug", anywhere: true },
  { word: "jizz", anywhere: true },
  { word: "masturbat", anywhere: true },
  { word: "porn", anywhere: true },
  { word: "hentai" },
  { word: "milf" },
  { word: "cum", endings: ["", "s", "ming"] },
  { word: "cock", endings: ["", "s", "sucker", "suckers", "sucking"] },
  { word: "dickhead" },
  { word: "pussy", endings: ["", "ies"] },
  { word: "twat" },
  { word: "slut" },
  { word: "whore" },
  { word: "skank" },
  { word: "bitch" },
  // Slurs and hate terms.
  { word: "nigger", anywhere: true },
  { word: "nigga", anywhere: true },
  { word: "faggot", anywhere: true },
  { word: "fag" },
  { word: "kike" },
  { word: "spic" },
  { word: "chink" },
  { word: "gook" },
  { word: "wetback" },
  { word: "raghead" },
  { word: "towelhead" },
  { word: "tranny" },
  { word: "dyke" },
  { word: "retard", endings: ["", "s", "ed"] },
  { word: "coon" },
  { word: "beaner" },
  { word: "kkk" },
  { word: "sieg heil" },
  { word: "heil hitler" },
];

/**
 * Words and phrases that hold a blocked word but are fine, such as places,
 * brands and a children's rhyme. Matched as whole words, after the same
 * clean-up as the text.
 */
const ALLOWED = [
  "scunthorpe",
  "snigger",
  "sniggers",
  "sniggered",
  "sniggering",
  "spic and span",
  "spic n span",
  "spick and span",
  "van dyke",
  "maine coon",
  "maine coons",
  "pussy willow",
  "pussy willows",
  "pussy cat",
  "pussy cats",
  "cock a doodle",
  "cock a doodle doo",
];

// Letters people swap in to get past a filter.
const LOOK_ALIKES: Record<string, string> = {
  "0": "o",
  "1": "i",
  "!": "i",
  "|": "i",
  "3": "e",
  "4": "a",
  "@": "a",
  "5": "s",
  $: "s",
  "7": "t",
  "+": "t",
};

/**
 * The text in lower case, without accents and with look-alike characters as
 * letters. Everything else becomes one space. `from[i]` is where letter i came from in the text, so
 * a match can be shown as the person typed it.
 */
function normalize(text: string): { letters: string; from: number[] } {
  let letters = "";
  const from: number[] = [];
  const chars = Array.from(text);
  let offset = 0;
  for (let i = 0; i < chars.length; i++) {
    const raw = chars[i];
    const start = offset;
    offset += raw.length;
    const base = raw.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    let letter = base.length === 1 ? (LOOK_ALIKES[base] ?? base) : " ";
    // A digit or symbol stands for a letter only when more of the word
    // follows it: "$lut" and "sh1t", but not "fuck!" or "a 1 b".
    if (letter !== base && !/[\p{L}\p{N}@$!|+]/u.test(chars[i + 1] ?? " ")) letter = " ";
    if (!/[a-z]/.test(letter)) letter = " ";
    if (letter === " " && letters.endsWith(" ")) continue;
    letters += letter;
    from.push(start);
  }
  return { letters, from };
}

/** Each run of single letters split by one kind of mark ("f.u.c.k", "f u c k") joined up, or null. */
function joinSpacedLetters(text: string): string | null {
  const spaced = /(?:^|[^\p{L}])((?:\p{L}[ ._*\-]){2,}\p{L})(?![\p{L}])/gu;
  let joined = text;
  let found = false;
  for (const match of text.matchAll(spaced)) {
    const run = match[1];
    const marks = new Set(Array.from(run).filter((_, i) => i % 2 === 1));
    if (marks.size !== 1) continue;
    found = true;
    joined = joined.replace(run, Array.from(run).filter((_, i) => i % 2 === 0).join(""));
  }
  return found ? joined : null;
}

/**
 * A word as a pattern where each letter can be typed more than once
 * ("fuuuck"), but a double letter can't be typed once, so "coon" doesn't
 * match "con".
 */
function stretch(word: string): string {
  return word.replace(/([a-z])\1*/g, (run) => (run.length === 1 ? `${run}+` : `${run[0]}{${run.length},}`));
}

type Pattern = { word: string; regex: RegExp };

const PATTERNS: Pattern[] = BLOCKED.map((entry) => {
  const spellings = [entry.word, ...(entry.spelled ?? [])].map(stretch);
  const stem = spellings.map((s) => s.replace(/ /g, " ?")).join("|");
  if (entry.anywhere) return { word: entry.word, regex: new RegExp(`(${stem})`, "g") };
  const endings = (entry.endings ?? ENDINGS).map(stretch).join("|");
  return { word: entry.word, regex: new RegExp(`(?<![a-z])((?:${stem})(?:${endings}))(?![a-z])`, "g") };
});

const ALLOWED_RANGES = ALLOWED.map((phrase) => new RegExp(`(?<![a-z])${stretch(phrase)}(?![a-z])`, "g"));

function findIn(text: string): string | null {
  const { letters, from } = normalize(text);
  const allowed: [number, number][] = [];
  for (const regex of ALLOWED_RANGES) {
    for (const match of letters.matchAll(regex)) allowed.push([match.index, match.index + match[0].length]);
  }
  for (const { regex } of PATTERNS) {
    for (const match of letters.matchAll(regex)) {
      const start = match.index;
      const end = start + match[0].length;
      if (allowed.some(([a, b]) => start >= a && end <= b)) continue;
      // Show the whole word it was found in, as typed.
      let wordStart = start;
      while (wordStart > 0 && letters[wordStart - 1] !== " ") wordStart--;
      let wordEnd = end;
      while (wordEnd < letters.length && letters[wordEnd] !== " ") wordEnd++;
      const textEnd = wordEnd < from.length ? from[wordEnd] : text.length;
      return text.slice(from[wordStart], textEnd).trim();
    }
  }
  return null;
}

/**
 * The first blocked word in the text, as the person typed it, or null when
 * there's none.
 */
export function blockedWord(text: string | null | undefined): string | null {
  if (!text) return null;
  const found = findIn(text);
  if (found) return found;
  const joined = joinSpacedLetters(text);
  return joined ? findIn(joined) : null;
}

/** What a form says when it refuses a word. */
export function blockedWordMessage(word: string): string {
  return `Take out "${word}" and try again.`;
}

/**
 * Like blockedWordsError, but reads the saved text only when a word is
 * found, so a save that's fine costs no extra query.
 */
export async function blockedWordsErrorUnlessSaved(
  texts: (string | null | undefined)[],
  loadSaved: () => Promise<(string | null | undefined)[]>,
): Promise<string | null> {
  if (!blockedWordsError(texts)) return null;
  return blockedWordsError(texts, await loadSaved());
}

/**
 * The message for the first blocked word in any of these texts, or null when
 * they're all fine. Pass the saved text as `before` to let a text through
 * when it hasn't changed, so an old word doesn't stop an unrelated edit.
 */
export function blockedWordsError(
  texts: (string | null | undefined)[],
  before?: (string | null | undefined)[],
): string | null {
  for (let i = 0; i < texts.length; i++) {
    const text = texts[i];
    if (before && (before[i] ?? "") === (text ?? "")) continue;
    const word = blockedWord(text);
    if (word) return blockedWordMessage(word);
  }
  return null;
}
