"use client";

import { useState } from "react";
import { AlignLeft, ChevronDown, CircleDot, Plus, SquareCheck, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/base/input/input";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { SegmentedControl } from "@/components/segmented-control";
import { ConfirmDeleteDialog } from "@/components/confirm-delete-dialog";
import {
  ANSWER_TYPES,
  ASK_PER,
  MAX_OPTIONS,
  MAX_OPTION_LENGTH,
  MAX_QUESTIONS,
  MAX_QUESTION_LABEL_LENGTH,
  QUESTION_PRESETS,
  ADDABLE_PRESETS,
  isChoice,
  isNamesQuestion,
  legacyKind,
  newQuestion,
  presetQuestion,
  type AnswerType,
  type RsvpQuestion,
} from "@/lib/rsvp-questions";
import { cx } from "@/lib/utils/cx";

/** A short random id for a question of the host's own. */
function newId(): string {
  return `q${Math.random().toString(36).slice(2, 8)}`;
}

const TYPE_ICONS: Record<AnswerType, typeof AlignLeft> = { text: AlignLeft, one: CircleDot, many: SquareCheck };

/** What a closed question shows beside its name: "Choose any + Other · Each person". */
function questionTags(question: RsvpQuestion): string[] {
  if (isNamesQuestion(question)) return ["Names", "Each person"];
  const type = ANSWER_TYPES.find((t) => t.value === question.type)?.label ?? "";
  const per = ASK_PER.find((p) => p.value === question.per)?.short ?? "";
  return [question.other ? `${type} + Other` : type, per, ...(question.required ? ["Required"] : [])];
}

/**
 * The host's RSVP questions on the event form. Each is a short answer, choose
 * one or choose any, asked once per RSVP or for each person
 * (src/lib/rsvp-questions.ts). One question is open at a time; the others
 * show their name and settings.
 *
 * Removing a question is at the bottom of the open question, and asks first,
 * since guests' answers to it stop showing once the event is saved.
 */
export function RsvpQuestionsEditor({
  questions,
  onChange,
  answerCounts = {},
  hideTitle = false,
}: {
  questions: RsvpQuestion[];
  onChange: (questions: RsvpQuestion[]) => void;
  /** How many guests answered each question, by id. */
  answerCounts?: Record<string, number>;
  /** Leaves out the "Questions" title, where a row above already says it. */
  hideTitle?: boolean;
}) {
  const [removing, setRemoving] = useState<RsvpQuestion | null>(null);
  // A question with no name yet starts open, so a new one can be filled in.
  const [openId, setOpenId] = useState<string | null>(() => questions.find((q) => !q.label)?.id ?? null);
  const update = (id: string, changes: Partial<RsvpQuestion>) =>
    onChange(
      questions.map((q) => {
        if (q.id !== id) return q;
        const next = { ...q, ...changes };
        // A choice question needs choices to fill in.
        if (isChoice(next) && next.options.length < 2) next.options = [...next.options, "", ""].slice(0, 2);
        return isNamesQuestion(next) ? next : { ...next, kind: legacyKind(next.type, next.per, q.kind) };
      }),
    );
  const remove = (id: string) => onChange(questions.filter((q) => q.id !== id));
  const add = (question: RsvpQuestion) => {
    onChange([...questions, question]);
    setOpenId(question.id);
  };
  // Each ready-made question makes sense once.
  const presets = ADDABLE_PRESETS.filter((preset) => !questions.some((q) => q.id === preset));

  return (
    <div className="flex flex-col gap-3">
      {!hideTitle && <p className="text-sm font-medium text-secondary">Questions</p>}
      {questions.length > 0 && (
        <ul className="flex flex-col gap-2">
          {questions.map((question) => {
            const open = openId === question.id;
            const name = question.label || "New question";
            return (
              <li
                key={question.id}
                className={cx("rounded-xl border bg-primary", open ? "border-brand-solid" : "border-secondary")}
              >
                <div className="flex items-center gap-1 pr-2">
                  <button
                    type="button"
                    aria-expanded={open}
                    onClick={() => setOpenId(open ? null : question.id)}
                    className="flex min-h-12 min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-xl py-2 pl-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-brand-solid"
                  >
                    <span className="min-w-0 flex-1">
                      <span className={cx("block truncate text-sm font-medium", question.label ? "text-primary" : "text-tertiary")}>
                        {name}
                      </span>
                      {!open && (
                        <span className="mt-1 flex flex-wrap gap-1">
                          {questionTags(question).map((tag) => (
                            <span key={tag} className="rounded-full bg-secondary px-2 py-0.5 text-xs font-medium text-tertiary">
                              {tag}
                            </span>
                          ))}
                        </span>
                      )}
                    </span>
                    <ChevronDown
                      aria-hidden="true"
                      className={cx("size-4 shrink-0 text-tertiary transition-transform", open && "rotate-180")}
                    />
                  </button>
                </div>
                {open && (
                  <QuestionSettings
                    question={question}
                    answered={answerCounts[question.id] ?? 0}
                    onChange={(changes) => update(question.id, changes)}
                    onRemove={() => setRemoving(question)}
                  />
                )}
              </li>
            );
          })}
        </ul>
      )}
      <ConfirmDeleteDialog
        open={removing !== null}
        onOpenChange={(open) => !open && setRemoving(null)}
        title="Remove this question?"
        description={removing ? removeQuestionText(removing, answerCounts[removing.id] ?? 0) : ""}
        phrase={null}
        confirmLabel="Remove question"
        onConfirm={() => {
          if (removing) remove(removing.id);
          setRemoving(null);
        }}
      />
      {questions.length < MAX_QUESTIONS && (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-tertiary">Add a question</p>
          <div className="grid grid-cols-3 gap-2">
            {ANSWER_TYPES.map(({ value, label }) => {
              const Icon = TYPE_ICONS[value];
              return (
                <button
                  key={value}
                  type="button"
                  onClick={() => add(newQuestion(value, newId()))}
                  className="flex min-h-16 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-primary px-2 text-sm font-medium text-primary transition outline-none hover:border-brand-solid hover:bg-primary_hover focus-visible:ring-2 focus-visible:ring-brand-solid"
                >
                  <Icon aria-hidden="true" className="size-4 text-brand-tertiary" />
                  {label}
                </button>
              );
            })}
          </div>
          {presets.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm text-tertiary">Or start from</span>
              {presets.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => add(presetQuestion(preset, preset, preset !== "diet"))}
                  className="inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-full border border-secondary px-3 text-sm font-medium text-secondary transition outline-none hover:border-primary hover:text-primary focus-visible:ring-2 focus-visible:ring-brand-solid max-sm:min-h-11"
                >
                  <Plus aria-hidden="true" className="size-3.5" />
                  {QUESTION_PRESETS[preset].name}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** What the dialog says before a question is removed. */
function removeQuestionText(question: RsvpQuestion, answered: number): string {
  const name = question.label.trim() ? `"${question.label.trim()}"` : "This question";
  if (answered === 0) return `${name} comes off the RSVP form when you save.`;
  return `${answered === 1 ? "1 guest has" : `${answered} guests have`} answered ${name}. Their answers won't show anymore once you save.`;
}

/**
 * An open question: its wording, answer type, choices, who it's asked of and
 * whether it's required, with Remove at the bottom.
 */
function QuestionSettings({
  question,
  answered,
  onChange,
  onRemove,
}: {
  question: RsvpQuestion;
  /** How many guests answered it. */
  answered: number;
  onChange: (changes: Partial<RsvpQuestion>) => void;
  onRemove: () => void;
}) {
  const names = isNamesQuestion(question);
  // A choice with words in it asks before it goes. An empty one goes at once.
  const [removingChoice, setRemovingChoice] = useState<number | null>(null);
  const setOption = (index: number, value: string) =>
    onChange({ options: question.options.map((o, i) => (i === index ? value : o)) });
  const removeChoice = (index: number) => onChange({ options: question.options.filter((_, j) => j !== index) });
  const choiceToRemove = removingChoice === null ? "" : (question.options[removingChoice] ?? "").trim();

  return (
    <div className="flex flex-col gap-4 border-t border-secondary p-3">
      <Input
        label="Question"
        value={question.label}
        onChange={(label) => onChange({ label })}
        maxLength={MAX_QUESTION_LABEL_LENGTH}
        placeholder={question.type === "text" ? "What song gets you dancing?" : "Need a ride from the station?"}
      />
      {names ? (
        <p className="text-sm text-tertiary">Asks for the name of each person a guest brings.</p>
      ) : (
        <>
          <SegmentedControl
            label="Answer"
            options={ANSWER_TYPES}
            value={question.type}
            onChange={(type) => onChange({ type, ...(type === "text" ? { other: false } : {}) })}
          />
          {isChoice(question) && (
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-1.5 text-sm font-medium text-secondary">Choices</legend>
              {question.options.map((option, i) => (
                <div key={i} className="flex items-center gap-1">
                  <Input
                    aria-label={`Choice ${i + 1}`}
                    value={option}
                    onChange={(value) => setOption(i, value)}
                    maxLength={MAX_OPTION_LENGTH}
                    placeholder={`Choice ${i + 1}`}
                    className="flex-1"
                  />
                  {question.options.length > 2 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Remove ${option.trim() ? `"${option.trim()}"` : `choice ${i + 1}`}`}
                      onClick={() => (option.trim() ? setRemovingChoice(i) : removeChoice(i))}
                    >
                      <X className="size-4" />
                    </Button>
                  )}
                </div>
              ))}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                {question.options.length < MAX_OPTIONS && (
                  <button
                    type="button"
                    onClick={() => onChange({ options: [...question.options, ""] })}
                    className="inline-flex cursor-pointer items-center gap-1 text-sm font-medium text-brand-tertiary hover:underline max-sm:min-h-11"
                  >
                    <Plus aria-hidden="true" className="size-4" />
                    Add a choice
                  </button>
                )}
                <Checkbox
                  isSelected={question.other}
                  onChange={(other) => onChange({ other })}
                  label={<span className="font-normal">Let guests write in &ldquo;Other&rdquo;</span>}
                />
              </div>
            </fieldset>
          )}
          <SegmentedControl
            label="Ask"
            options={ASK_PER.map(({ value, label }) => ({ value, label }))}
            value={question.per}
            onChange={(per) => onChange({ per })}
          />
        </>
      )}
      <Checkbox
        isSelected={question.required}
        onChange={(required) => onChange({ required })}
        label={<span className="font-normal">Guests must answer</span>}
      />
      <div className="border-t border-secondary pt-3">
        <button
          type="button"
          onClick={onRemove}
          className="inline-flex cursor-pointer items-center gap-1.5 text-sm font-medium text-tertiary outline-none hover:text-error-primary focus-visible:ring-2 focus-visible:ring-brand-solid max-sm:min-h-11"
        >
          <Trash2 aria-hidden="true" className="size-4" />
          Remove question
        </button>
      </div>
      <ConfirmDeleteDialog
        open={removingChoice !== null}
        onOpenChange={(open) => !open && setRemovingChoice(null)}
        title="Remove this choice?"
        description={
          answered > 0
            ? `Guests who picked "${choiceToRemove}" keep their answer, but it shows as their own.`
            : `"${choiceToRemove}" comes off the RSVP form when you save.`
        }
        phrase={null}
        confirmLabel="Remove choice"
        onConfirm={() => {
          if (removingChoice !== null) removeChoice(removingChoice);
          setRemovingChoice(null);
        }}
      />
    </div>
  );
}
