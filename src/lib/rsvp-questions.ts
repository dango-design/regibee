// RSVP questions (#100): what a host asks guests besides how many are coming.
// The questions live on events.rsvp_questions and each guest's answers on
// event_guests.answers
// (supabase/migrations/20261112053850_rsvp_questions_and_messages.sql).
//
// Every question has one of three answer types: a short answer, choose one,
// or choose any. A choice question can let guests write in their own answer
// ("Other"). Each question is asked once per RSVP or for each person coming.
// Meal choice and dietary needs are ready-made questions built from these.
// The names of plus-ones is the one special question: it asks for the name of
// each person the guest brings.
//
// Older phone app builds only know `kind` (meal, diet, plus_ones or text), so
// every question keeps one that those builds can show (legacyKind), and the
// server reads what they send back leniently (readAnswers).
//
// This file has no imports, so the browser, the server and tests can all use it.

/** What older phone app builds read to show a question. Newer code reads `type` and `per`. */
export type QuestionKind = "meal" | "diet" | "plus_ones" | "text";

/** How a guest answers: a short answer, one of the choices, or any of them. */
export type AnswerType = "text" | "one" | "many";

/** Whether a question is asked once for the whole RSVP or for each person coming. */
export type AskPer = "party" | "person";

export interface RsvpQuestion {
  /** Short and unique within the event. Answers are stored under it. */
  id: string;
  /** For older phone app builds. "plus_ones" marks the names question. */
  kind: QuestionKind;
  /** What the guest reads: "Meal choice", "Any allergies?". */
  label: string;
  required: boolean;
  type: AnswerType;
  per: AskPer;
  /** The choices, for a choose-one or choose-any question. */
  options: string[];
  /** A choice question lets guests write in their own answer. */
  other: boolean;
}

/**
 * A guest's answers, by question id. What each holds depends on the question:
 * - once per RSVP: a string (short answer or choose one), or a list of picks (choose any)
 * - for each person: a list with one entry per person, in party order. Each
 *   entry is a string, or a list of picks for choose any.
 * A choose-one or choose-any answer that isn't one of the choices is a
 * guest's own ("Other").
 */
export type RsvpAnswers = Record<string, string | string[] | string[][]>;

export const MAX_QUESTIONS = 8;
export const MAX_QUESTION_LABEL_LENGTH = 120;
export const MAX_OPTIONS = 8;
export const MAX_OPTION_LENGTH = 60;
export const MAX_ANSWER_LENGTH = 500;
export const MAX_NAME_LENGTH = 100;

export const ANSWER_TYPES: { value: AnswerType; label: string }[] = [
  { value: "text", label: "Short answer" },
  { value: "one", label: "Choose one" },
  { value: "many", label: "Choose any" },
];

export const ASK_PER: { value: AskPer; label: string; short: string }[] = [
  { value: "person", label: "For each person", short: "Each person" },
  { value: "party", label: "Once per RSVP", short: "Once" },
];

/** The ready-made questions a host can start from. */
export type QuestionPreset = "meal" | "diet" | "plus_ones";

export const QUESTION_PRESETS: Record<QuestionPreset, Omit<RsvpQuestion, "id" | "required"> & { name: string }> = {
  meal: {
    name: "Meal choice",
    kind: "meal",
    label: "Meal choice",
    type: "one",
    per: "person",
    options: ["Chicken", "Fish", "Vegetarian"],
    other: false,
  },
  diet: {
    name: "Dietary needs",
    kind: "meal",
    label: "Dietary needs",
    type: "many",
    per: "person",
    options: ["Vegetarian", "Vegan", "Gluten-free", "Dairy-free", "Nut allergy"],
    other: true,
  },
  plus_ones: {
    name: "Names of plus-ones",
    kind: "plus_ones",
    label: "Who's coming with you?",
    type: "text",
    per: "person",
    options: [],
    other: false,
  },
};

export const QUESTION_PRESET_IDS = Object.keys(QUESTION_PRESETS) as QuestionPreset[];

/**
 * The ready-made questions a host can add. The RSVP form names everyone
 * coming (src/lib/rsvp-party.ts), so the plus-ones' names question is only
 * kept for events that already ask it.
 */
export const ADDABLE_PRESETS: QuestionPreset[] = ["meal", "diet"];

/** The question a guest's plus-ones' names go under, when the event asks for them. */
export function isNamesQuestion(question: Pick<RsvpQuestion, "kind">): boolean {
  return question.kind === "plus_ones";
}

/**
 * Whether it asks what guests can't or don't eat. It goes by the words, since
 * the ready-made question saves the same kind as a meal choice (legacyKind).
 */
export function asksDiet(question: Pick<RsvpQuestion, "kind" | "label" | "options">): boolean {
  return question.kind === "diet" || [question.label, ...question.options].some((words) => /\bdiet|allerg/i.test(words));
}

/** Whether guests pick from choices. */
export function isChoice(question: Pick<RsvpQuestion, "type">): boolean {
  return question.type === "one" || question.type === "many";
}

/**
 * The kind older phone app builds show a question as. They show a "meal" as
 * one choice for each person, and anything else as a text field.
 */
export function legacyKind(type: AnswerType, per: AskPer, saved?: unknown): QuestionKind {
  const kind: QuestionKind = per === "person" && type !== "text" ? "meal" : "text";
  // A dietary-needs question from before keeps its kind, so older builds keep its placeholder.
  return kind === "text" && saved === "diet" ? "diet" : kind;
}

const ID_PATTERN = /^[a-z0-9_]{1,16}$/;
const LEGACY_KINDS = new Set(["meal", "diet", "plus_ones", "text"]);

/** A ready-made question, with its usual wording. */
export function presetQuestion(preset: QuestionPreset, id: string, required = false): RsvpQuestion {
  const { name: _name, ...question } = QUESTION_PRESETS[preset];
  return { ...question, id, required, options: [...question.options] };
}

/**
 * A new question of the host's own, asked once per RSVP. A choice question
 * starts with two empty choices to fill in.
 */
export function newQuestion(type: AnswerType, id: string): RsvpQuestion {
  return {
    id,
    kind: legacyKind(type, "party"),
    label: "",
    required: false,
    type,
    per: "party",
    options: type === "text" ? [] : ["", ""],
    other: false,
  };
}

/**
 * The questions a new event of an occasion starts with. Ids are the preset's
 * name, which is unique since each preset appears once. Dietary needs is
 * optional; the rest are required.
 */
export function defaultQuestions(presets: readonly QuestionPreset[] | undefined): RsvpQuestion[] {
  return (presets ?? []).map((preset) => presetQuestion(preset, preset, preset !== "diet"));
}

function cleanOptions(raw: unknown): string[] {
  const options = (Array.isArray(raw) ? raw : [])
    .map((o: unknown) => (typeof o === "string" ? o.trim().slice(0, MAX_OPTION_LENGTH) : ""))
    .filter(Boolean);
  return [...new Set(options)].slice(0, MAX_OPTIONS);
}

/**
 * The questions as the host sent them, trimmed and checked. A question sent
 * with only a `kind`, as from an older phone app, gets the type and scope
 * that kind always had: a meal is one choice for each person, anything else
 * a short answer once per RSVP.
 */
export function cleanQuestions(raw: unknown): { questions: RsvpQuestion[] } | { error: string } {
  const broken = { error: "The RSVP questions didn't come through. Try again." };
  if (!Array.isArray(raw)) return broken;
  if (raw.length > MAX_QUESTIONS) return { error: `An event can ask up to ${MAX_QUESTIONS} questions.` };
  const questions: RsvpQuestion[] = [];
  const ids = new Set<string>();
  for (const item of raw) {
    const id = typeof item?.id === "string" ? item.id : "";
    if (!ID_PATTERN.test(id) || ids.has(id)) return broken;
    const label = typeof item.label === "string" ? item.label.trim().slice(0, MAX_QUESTION_LABEL_LENGTH) : "";
    if (!label) return { error: "Write each RSVP question, or remove the empty one." };
    const required = item.required === true;
    ids.add(id);
    if (item.kind === "plus_ones") {
      questions.push({ ...presetQuestion("plus_ones", id, required), label });
      continue;
    }
    const hasType = item.type === "text" || item.type === "one" || item.type === "many";
    if (!hasType && !LEGACY_KINDS.has(item.kind)) return broken;
    const type: AnswerType = hasType ? item.type : item.kind === "meal" ? "one" : "text";
    const per: AskPer =
      item.per === "person" || item.per === "party" ? item.per : !hasType && item.kind === "meal" ? "person" : "party";
    const options = type === "text" ? [] : cleanOptions(item.options);
    if (type !== "text" && options.length < 2) return { error: `Give "${label}" at least two choices.` };
    questions.push({
      id,
      kind: legacyKind(type, per, item.kind),
      label,
      required,
      type,
      per,
      options,
      other: type !== "text" && item.other === true,
    });
  }
  return { questions };
}

/** Reads questions saved on an event, skipping anything that doesn't fit. */
export function storedQuestions(raw: unknown): RsvpQuestion[] {
  const cleaned = cleanQuestions(Array.isArray(raw) ? raw : []);
  return "questions" in cleaned ? cleaned.questions : [];
}

/**
 * How many names a plus-ones question asks for: everyone coming but the guest.
 * In a household (src/lib/households.ts), `named` is how many of its people
 * are going, and the question asks only for the others they bring.
 */
export function plusOneCount(partySize: number, named = 0): number {
  return Math.max(partySize - Math.max(named, 1), 0);
}

function text(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

/** A choose-any answer as a list of picks. A single string, as from an older app build, is one pick. */
function picksOf(value: unknown): string[] {
  const list = Array.isArray(value) ? value : typeof value === "string" ? [value] : [];
  return [...new Set(list.map((v) => text(v, MAX_OPTION_LENGTH)).filter(Boolean))];
}

/** Whether a pick is one of the choices, or the guest's own when the question allows it. */
function pickFits(question: RsvpQuestion, pick: string): boolean {
  return question.options.includes(pick) || question.other;
}

/** One person's (or the RSVP's) answer to a question, checked. */
function readOne(question: RsvpQuestion, value: unknown): { value: string | string[] } | { error: string } {
  if (question.type === "many") {
    const picks = picksOf(value);
    // The choices, and at most one answer of the guest's own.
    const own = picks.filter((p) => !question.options.includes(p));
    if (own.length > (question.other ? 1 : 0)) return { error: `Choose from the choices for "${question.label}".` };
    return { value: picks };
  }
  const limit = question.type === "one" ? MAX_OPTION_LENGTH : MAX_ANSWER_LENGTH;
  const answer = text(Array.isArray(value) ? value[0] : value, limit);
  if (question.type === "one" && answer && !pickFits(question, answer)) {
    return { error: `Choose one of the choices for "${question.label}".` };
  }
  return { value: answer };
}

function isEmpty(value: string | string[]): boolean {
  return Array.isArray(value) ? value.length === 0 : !value;
}

function requiredError(question: RsvpQuestion, people: number): string {
  const verb = question.type === "text" ? "Answer" : "Choose";
  return question.per === "person" && people > 1
    ? `${verb} "${question.label}" for each person.`
    : `${verb} "${question.label}".`;
}

/**
 * A guest's answers, checked against the questions. `partySize` is how many
 * people are coming, the guest included: a question for each person takes one
 * answer each, and a plus-ones question one name for each person but the
 * guest. `named` is the household's people who are going, in order: their
 * answers come first, and the plus-ones question asks only for the others.
 *
 * Older phone app builds send a single string for questions they show as a
 * text field. It counts as the first person's answer, or as one pick.
 */
export function readAnswers(
  questions: RsvpQuestion[],
  raw: unknown,
  partySize: number,
  named: readonly string[] = [],
): { answers: RsvpAnswers } | { error: string } {
  const given = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const answers: RsvpAnswers = {};
  const people = Math.max(partySize, 1);
  for (const question of questions) {
    const value = given[question.id];
    if (isNamesQuestion(question)) {
      const count = plusOneCount(partySize, named.length);
      if (count === 0) continue;
      const list = Array.isArray(value) ? value : [];
      const names = Array.from({ length: count }, (_, i) => text(list[i], MAX_NAME_LENGTH));
      if (question.required && names.some((n) => !n)) {
        return {
          error: named.length > 1
            ? count === 1 ? "Add the name of the other person coming." : "Add the name of each other person coming."
            : count === 1 ? "Add the name of the person coming with you." : "Add the name of each person coming with you.",
        };
      }
      if (names.some(Boolean)) answers[question.id] = names;
    } else if (question.per === "person") {
      const list = Array.isArray(value) ? value : value === undefined ? [] : [value];
      const read: (string | string[])[] = [];
      for (let i = 0; i < people; i++) {
        const one = readOne(question, list[i]);
        if ("error" in one) return one;
        read.push(one.value);
      }
      if (question.required && read.some(isEmpty)) return { error: requiredError(question, people) };
      if (read.some((v) => !isEmpty(v))) {
        answers[question.id] = question.type === "many" ? (read as string[][]) : (read as string[]);
      }
    } else {
      const one = readOne(question, value);
      if ("error" in one) return one;
      if (question.required && isEmpty(one.value)) return { error: requiredError(question, 1) };
      if (!isEmpty(one.value)) answers[question.id] = one.value;
    }
  }
  return { answers };
}

/** Reads answers saved on a guest. */
export function storedAnswers(raw: unknown): RsvpAnswers {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const answers: RsvpAnswers = {};
  for (const [id, value] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof value === "string") answers[id] = value;
    else if (Array.isArray(value)) {
      answers[id] = value.some(Array.isArray)
        ? value.map((v) => (Array.isArray(v) ? v.filter((p): p is string => typeof p === "string") : typeof v === "string" && v ? [v] : []))
        : value.filter((v): v is string => typeof v === "string");
    }
  }
  return answers;
}

/** The answer of the person at `index` for a question asked of each person, as saved. */
export function personAnswer(answers: RsvpAnswers, id: string, index: number): string | string[] {
  const value = answers[id];
  return Array.isArray(value) ? (value[index] ?? "") : index === 0 && typeof value === "string" ? value : "";
}

/**
 * A guest's answers as lines to show: "Meal choice: Chicken, Fish". An answer
 * for each person names them when there's more than one: a household's people
 * going (`named`) first, then the people they bring (`party`, their names from
 * src/lib/rsvp-party.ts, or for an RSVP from before, the plus-ones' names).
 */
export function answerLines(
  questions: RsvpQuestion[],
  answers: RsvpAnswers,
  guestName?: string,
  named: readonly string[] = [],
  party?: readonly string[] | null,
): { label: string; value: string }[] {
  const names = party ?? plusOneNames(questions, answers);
  const labelled = Boolean(party);
  const lines: { label: string; value: string }[] = [];
  for (const question of questions) {
    const value = shownAnswer(question, answers, names, guestName, named, labelled);
    if (value) lines.push({ label: question.label, value });
  }
  return lines;
}

function plusOneNames(questions: RsvpQuestion[], answers: RsvpAnswers): string[] {
  const plusOnes = questions.find(isNamesQuestion);
  const value = plusOnes ? answers[plusOnes.id] : undefined;
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
}

/**
 * Who the person at `index` of a party is: a household's people going come
 * first (`named`), then the plus-ones. Without a household, the guest is first.
 */
export function personName(index: number, plusOnes: readonly string[], named: readonly string[], guestName?: string): string {
  if (named.length > 0) {
    return index < named.length ? named[index] : plusOnes[index - named.length]?.trim() || `Guest ${index + 1}`;
  }
  return index === 0 ? (guestName ?? "Guest") : plusOnes[index - 1]?.trim() || `Guest ${index + 1}`;
}

function entryText(entry: string | string[] | undefined): string {
  if (entry === undefined) return "";
  return Array.isArray(entry) ? entry.filter(Boolean).join(", ") : entry;
}

/** One answer as text to show, or "" when there's none. */
function shownAnswer(
  question: RsvpQuestion,
  answers: RsvpAnswers,
  names: readonly string[],
  guestName?: string,
  named: readonly string[] = [],
  /** Name each person whenever there's more than one, as with a saved party. */
  labelled = false,
): string {
  const value = answers[question.id];
  if (value === undefined) return "";
  if (!Array.isArray(value)) return value;
  if (isNamesQuestion(question) || question.per === "party") return (value as string[]).filter(Boolean).join(", ");
  const entries = (value as (string | string[])[]).map(entryText);
  // A choose-any answer can hold commas, so people are set apart with semicolons.
  const between = question.type === "many" ? "; " : ", ";
  return names.some(Boolean) || named.length > 1 || (labelled && entries.length > 1)
    ? entries
        .map((entry, i) => (entry ? `${personName(i, names, named, guestName)}: ${entry}` : ""))
        .filter(Boolean)
        .join(between)
    : entries.filter(Boolean).join(between);
}

/**
 * The questions that apply to a party of this size. A plus-ones question
 * applies only when the guest brings someone.
 */
export function questionsForParty(
  questions: RsvpQuestion[],
  partySize: number,
  named: readonly string[] = [],
  /** The RSVP names its people itself (src/lib/rsvp-party.ts), so the names question isn't asked. */
  withParty = false,
): RsvpQuestion[] {
  return questions.filter((q) => !isNamesQuestion(q) || (!withParty && plusOneCount(partySize, named.length) > 0));
}

/**
 * Whether a question still needs something from the guest: an answer is
 * empty, or missing for someone in the party.
 */
function isMissing(question: RsvpQuestion, answers: RsvpAnswers, partySize: number, named: readonly string[]): boolean {
  if (isNamesQuestion(question)) {
    const value = answers[question.id];
    const list = Array.isArray(value) ? value : [];
    return Array.from({ length: plusOneCount(partySize, named.length) }, (_, i) => entryText(list[i]).trim()).some((v) => !v);
  }
  if (question.per === "person") {
    return Array.from({ length: Math.max(partySize, 1) }, (_, i) => entryText(personAnswer(answers, question.id, i)).trim()).some(
      (v) => !v,
    );
  }
  return !entryText(answers[question.id] as string | string[] | undefined).trim();
}

/**
 * The questions that apply to the guest's party and aren't fully answered
 * yet, optional ones included. A required one is missing when the host added
 * it after the guest answered, or made an optional one required.
 */
export function missingAnswers(
  questions: RsvpQuestion[],
  answers: RsvpAnswers,
  partySize: number,
  named: readonly string[] = [],
  withParty = false,
): RsvpQuestion[] {
  return questionsForParty(questions, partySize, named, withParty).filter((q) => isMissing(q, answers, partySize, named));
}

/**
 * Every question that applies to the guest, in the host's order, with the
 * guest's answer as a line to show, or null when they haven't answered it.
 * The guest's own page uses it, so they can see what they skipped and what
 * the host added after they RSVP'd.
 */
export function answerRows(
  questions: RsvpQuestion[],
  answers: RsvpAnswers,
  partySize: number,
  guestName?: string,
  named: readonly string[] = [],
  party?: readonly string[] | null,
): { id: string; label: string; value: string | null; parts: AnswerPart[] | null }[] {
  const names = party ?? plusOneNames(questions, answers);
  return questionsForParty(questions, partySize, named, Boolean(party)).map((question) => ({
    id: question.id,
    label: question.label,
    value: shownAnswer(question, answers, names, guestName, named, Boolean(party)) || null,
    parts: answerParts(question, answers, names, guestName, named, Boolean(party)),
  }));
}

/** One person's answer to a question asked of each person. */
export interface AnswerPart {
  who: string;
  text: string;
}

/**
 * A question asked of each person, answered for more than one, as each
 * person's answer on its own, so a page can show them apart. Null when the
 * answer is one line, as `shownAnswer` gives it with no names.
 */
function answerParts(
  question: RsvpQuestion,
  answers: RsvpAnswers,
  names: readonly string[],
  guestName?: string,
  named: readonly string[] = [],
  labelled = false,
): AnswerPart[] | null {
  const value = answers[question.id];
  if (!Array.isArray(value) || isNamesQuestion(question) || question.per === "party") return null;
  const entries = (value as (string | string[])[]).map(entryText);
  if (!(names.some(Boolean) || named.length > 1 || (labelled && entries.length > 1))) return null;
  const parts = entries
    .map((text, i) => ({ who: personName(i, names, named, guestName), text }))
    .filter((part) => part.text);
  return parts.length > 0 ? parts : null;
}

/** A question as a label before its answer: "Meal choice:", but "Who's coming with you?" as it is. */
export function answerLabel(label: string): string {
  return /[?:.!]$/.test(label.trim()) ? label.trim() : `${label.trim()}:`;
}

export interface ChoiceCount {
  question: RsvpQuestion;
  /** How many picked each choice, in the host's order. */
  counts: { option: string; count: number }[];
  /** Answers guests wrote in themselves, as written. */
  others: string[];
  /** People (for each person) or RSVPs (once per RSVP) with no answer. */
  unanswered: number;
}

/**
 * For each choice question, how many picked each choice, among guests who are
 * going. A question for each person counts people, up to each guest's party
 * size; one asked once counts RSVPs.
 */
export function choiceCounts(
  questions: RsvpQuestion[],
  guests: { rsvp_status: string; answers: RsvpAnswers; party_size?: number | null }[],
): ChoiceCount[] {
  return questions.filter(isChoice).map((question) => {
    const counts = new Map(question.options.map((o) => [o, 0]));
    const others: string[] = [];
    let unanswered = 0;
    const tally = (entry: string | string[] | undefined) => {
      const picks = (Array.isArray(entry) ? entry : entry ? [entry] : []).filter(Boolean);
      if (picks.length === 0) unanswered += 1;
      for (const pick of picks) {
        if (counts.has(pick)) counts.set(pick, (counts.get(pick) ?? 0) + 1);
        else others.push(pick);
      }
    };
    for (const guest of guests.filter((g) => g.rsvp_status === "yes")) {
      const value = guest.answers[question.id];
      if (question.per === "person") {
        const list = Array.isArray(value) ? (value as (string | string[])[]) : typeof value === "string" ? [value] : [];
        const people = Math.max(guest.party_size ?? list.length, 1);
        for (let i = 0; i < people; i++) tally(list[i]);
      } else {
        tally(value as string | string[] | undefined);
      }
    }
    return { question, counts: [...counts].map(([option, count]) => ({ option, count })), others, unanswered };
  });
}

/**
 * A choice question's counts as one line: "Chicken: 12 · Fish: 8 · Other: No
 * shellfish (2), Soy". Write-ins that match except for case count together.
 */
export function choiceSummary(tally: ChoiceCount): string {
  const own = new Map<string, { text: string; count: number }>();
  for (const answer of tally.others) {
    const key = answer.toLowerCase();
    const seen = own.get(key);
    if (seen) seen.count += 1;
    else own.set(key, { text: answer, count: 1 });
  }
  const parts = tally.counts.map((c) => `${c.option}: ${c.count}`);
  if (own.size > 0) {
    parts.push(`Other: ${[...own.values()].map((o) => (o.count > 1 ? `${o.text} (${o.count})` : o.text)).join(", ")}`);
  }
  return parts.join(" · ");
}

/** "3 people without an answer", or "3 RSVPs" for a question asked once. Empty with none. */
export function unansweredText(tally: ChoiceCount): string {
  const n = tally.unanswered;
  if (n === 0) return "";
  const noun = tally.question.per === "person" ? (n === 1 ? "person" : "people") : n === 1 ? "RSVP" : "RSVPs";
  return `${n} ${noun} without an answer`;
}

/**
 * The answers for each person after the people coming change: someone left
 * out, added or moved. `before` and `after` name each person in order by a
 * key that stays with them (a family member's id, or a card's own key), so
 * each answer stays with its person.
 */
export function movePersonAnswers(
  questions: RsvpQuestion[],
  answers: RsvpAnswers,
  before: readonly string[],
  after: readonly string[],
): RsvpAnswers {
  const next: RsvpAnswers = { ...answers };
  for (const question of questions) {
    if (question.per !== "person" || isNamesQuestion(question) || answers[question.id] === undefined) continue;
    const moved = after.map((key) => {
      const i = before.indexOf(key);
      return i === -1 ? (question.type === "many" ? [] : "") : personAnswer(answers, question.id, i);
    });
    next[question.id] = moved as string[] | string[][];
  }
  return next;
}

/**
 * How many guests answered each question, by question id: an RSVP counts
 * once when anyone on it gave an answer. The event form uses it to warn
 * before a question with answers is removed.
 */
export function answerCounts(answersByGuest: unknown[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const raw of answersByGuest) {
    for (const [id, value] of Object.entries(storedAnswers(raw))) {
      const given = Array.isArray(value) ? value.some((v) => entryText(v).trim()) : value.trim();
      if (given) counts[id] = (counts[id] ?? 0) + 1;
    }
  }
  return counts;
}
