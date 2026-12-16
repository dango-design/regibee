"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Baby, Check, ClipboardList, Gift, Heart, Link2, Loader2, Mail, Shuffle, Users, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/base/input/input";
import { PreviewEmailButton } from "@/components/email-pane";
import { ListPickCard } from "@/components/list-swatch";
import { useUnsavedChangesWarning } from "@/components/unsaved-changes-warning";
import { answerFrom } from "@/lib/action-answer";
import { previewListRequest } from "@/lib/actions/email-previews";
import { startPlan, type PlanInput } from "@/lib/actions/events";
import type { PickableList } from "@/lib/list-look";
import { themeForTint } from "@/lib/occasion-theme";
import {
  AUDIENCE_LABELS,
  OCCASION_GROUPS,
  giftPlanLabel,
  giftPlanRows,
  listTitleFor,
  nameLabelFor,
  occasionFor,
  startingGiftPlan,
  usuallyHasGifts,
  type Audience,
  type GiftPlan,
  type OccasionId,
} from "@/lib/occasions";
import { cx } from "@/lib/utils/cx";

type Step = "what" | "who" | "gifts" | "name";
const STEPS: { id: Step; label: string }[] = [
  { id: "what", label: "What" },
  { id: "who", label: "Who it's for" },
  { id: "gifts", label: "Gifts" },
  { id: "name", label: "Name it" },
];

export interface PlanPickerState {
  step: Step;
  occasion: OccasionId | null;
  audience: Audience | null;
  name: string;
  gifts: GiftPlan | null;
  linkUrl: string;
  /** One of your own lists, for "link". Picked instead of pasting a link. */
  registryId: string;
  askEmail: string;
  title: string;
  date: string;
}

const EMPTY: PlanPickerState = {
  step: "what",
  occasion: null,
  audience: null,
  name: "",
  gifts: null,
  linkUrl: "",
  registryId: "",
  askEmail: "",
  title: "",
  date: "",
};

function Choice({
  selected,
  onClick,
  label,
  hint,
  icon: Icon,
  compact = false,
  className,
}: {
  selected: boolean;
  onClick: () => void;
  label: string;
  hint?: string;
  /** A main choice's picture. It turns into a check once chosen. */
  icon?: LucideIcon;
  /** A smaller choice, for the ones after the main few. */
  compact?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cx(
        "flex cursor-pointer items-start rounded-xl border text-left transition outline-none focus-visible:ring-2 focus-visible:ring-brand-solid",
        compact ? "px-3 py-2" : "px-4 py-3",
        Icon ? "gap-3" : "flex-col gap-0.5",
        selected ? "border-brand-solid bg-brand-primary" : "border-secondary hover:border-primary",
        className,
      )}
    >
      {Icon && (
        <span
          aria-hidden="true"
          className={cx(
            "flex size-9 shrink-0 items-center justify-center rounded-full",
            selected ? "bg-brand-solid text-primary_on-brand" : "bg-brand-primary text-brand-tertiary",
          )}
        >
          {selected ? <Check className="size-4" /> : <Icon className="size-4" />}
        </span>
      )}
      <span className="flex flex-col gap-0.5">
        <span className={cx("flex items-center gap-2 text-primary", compact ? "text-sm font-medium" : Icon ? "font-semibold" : "font-medium")}>
          {selected && !Icon && <Check aria-hidden="true" className="size-4 text-brand-tertiary" />}
          {label}
        </span>
        {hint && <span className={cx("text-tertiary", compact ? "text-xs" : "text-sm")}>{hint}</span>}
      </span>
    </button>
  );
}

/**
 * Gift lists that don't need an event. Each opens the registry form with its
 * type already chosen, so making one never asks about a party.
 */
const LISTS_ON_THEIR_OWN: { label: string; hint: string; href: string; icon: LucideIcon }[] = [
  { label: "Baby registry", hint: "For a new arrival", href: "/dashboard/registry/new?type=baby", icon: Baby },
  {
    label: "Wedding registry",
    hint: "For the two of you",
    href: "/dashboard/registry/new?type=personal&occasion=wedding",
    icon: Heart,
  },
  {
    label: "Wishlist",
    hint: "Birthday, Christmas, a new home, or anything",
    href: "/dashboard/registry/new?type=personal",
    icon: Gift,
  },
];

const PLAN_ICONS: Partial<Record<GiftPlan, LucideIcon>> = {
  new_list: Gift,
  link: Link2,
  ask: Mail,
  everyone: Users,
  exchange: Shuffle,
  signup: ClipboardList,
};

/**
 * The one New button's page. It starts with two kinds of thing to make,
 * gift lists first, or events first when opened from the Events tab:
 *
 * - A gift list on its own. These link to the registry form, with no event.
 * - An event. Three questions (what, who it's for, how gifts work) and a
 *   name, then startPlan makes the event, with a gift list if the host wants
 *   one. Occasions where guests usually bring no gifts, like a potluck, skip
 *   the gifts question (usuallyHasGifts).
 *
 * "Plan an event" on a list's page opens it with that list (`fromList`). It
 * then shows only events, skips the gifts question and links the list.
 */
export function PlanPicker({
  myName = "",
  myLists = [],
  eventsFirst = false,
  fromList = null,
  initial,
  startAction = startPlan,
}: {
  /** The signed-in person's first name, for plans that are for them. */
  myName?: string;
  /** The lists the signed-in person owns or manages, to link one without its link. */
  myLists?: PickableList[];
  /** Put events before gift lists. The Events tab's New button asks for this. */
  eventsFirst?: boolean;
  /** The list "Plan an event" was clicked on. The event links it. */
  fromList?: { id: string; title: string } | null;
  /** Stories start partway through. */
  initial?: Partial<PlanPickerState>;
  /** Makes the plan. Stories pass a stand-in. */
  startAction?: (input: PlanInput) => Promise<{ error: string | null; href?: string }>;
}) {
  const [state, setState] = useState<PlanPickerState>({ ...EMPTY, ...initial });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const occasion = state.occasion ? occasionFor(state.occasion) : null;
  const audiences = (occasion?.audiences ?? []) as readonly Audience[];
  const giftRows = state.audience ? giftPlanRows(state.audience, occasion) : { main: [], other: [] };
  // Someone else's list is theirs, so it's pasted. Every other plan can pick one of yours.
  const pickableLists = state.audience === "someone" ? [] : myLists;
  const pickedList = myLists.find((l) => l.id === state.registryId) ?? null;
  // A meal train has no day of its own; the date is its first drop-off day.
  const mealTrain = state.occasion === "meal_train";
  const nameLabel = state.audience ? nameLabelFor(state.audience) : null;
  // The gifts step is optional. With nothing picked, its button skips it.
  const giftsPicked = Boolean(state.gifts && state.gifts !== "later");
  // A potluck or a game night usually has no gifts, so the picker doesn't ask.
  // The host can add them from the event later.
  // From a list, the list is how gifts work.
  const asksGifts = !fromList && (!state.occasion || usuallyHasGifts(state.occasion));
  const steps = asksGifts ? STEPS : STEPS.filter((s) => s.id !== "gifts");

  const update = (changes: Partial<PlanPickerState>) => {
    setError("");
    setState((current) => ({ ...current, ...changes }));
  };

  /** The title the last step starts with. */
  const suggestedTitle = (next: PlanPickerState) => {
    if (!next.occasion) return "";
    const chosen = occasionFor(next.occasion);
    return chosen.titleFor(next.name);
  };

  const goTo = (step: Step, changes: Partial<PlanPickerState> = {}) => {
    const next = { ...state, ...changes, step };
    if (step === "name") next.title = suggestedTitle(next);
    setError("");
    setState(next);
  };

  const chooseOccasion = (id: OccasionId) => {
    const chosen = occasionFor(id);
    const only = chosen.audiences.length === 1 ? chosen.audiences[0] : null;
    const audience = only ?? (chosen.audiences.includes(state.audience as never) ? state.audience : chosen.audiences[0]);
    const changes: Partial<PlanPickerState> = {
      occasion: id,
      audience,
      // Christmas and a holiday party start with each guest linking their own wishlist.
      gifts: audience ? startingGiftPlan(audience, chosen) : null,
    };
    if (only === "everyone") {
      // A gift exchange occasion is a Secret Santa: names are drawn.
      goTo("name", { ...changes, gifts: "exchange" });
    } else if (only && (!chosen.gifts || fromList)) {
      goTo("name", { ...changes, gifts: changes.gifts ?? "later" });
    } else if (only) {
      goTo("gifts", changes);
    } else {
      goTo("who", { ...changes, name: changes.audience === "me" && !state.name ? myName : state.name });
    }
  };

  const chooseAudience = (audience: Audience) => {
    update({ audience, name: audience === "me" ? state.name || myName : state.name, gifts: startingGiftPlan(audience, occasion) });
  };

  const afterWho = () => {
    if (nameLabel && !state.name.trim() && state.audience !== "me") {
      setError(`Add ${state.audience === "someone" ? "their name" : state.audience === "child" ? "your child's name" : "your names"}.`);
      return;
    }
    if (!asksGifts) {
      goTo("name", { gifts: state.gifts ?? "later" });
      return;
    }
    goTo("gifts");
  };

  const afterGifts = () => {
    if (!giftsPicked) {
      goTo("name", { gifts: "later" });
      return;
    }
    if (state.gifts === "link" && !state.linkUrl.trim() && !pickedList) {
      setError(pickableLists.length > 0 ? "Pick one of your lists, or paste a link." : "Paste the link to the list.");
      return;
    }
    if (state.gifts === "ask" && !state.askEmail.trim()) {
      setError("Add their email address, so we can ask them.");
      return;
    }
    goTo("name");
  };

  /** Picks a gift plan, or unpicks it when it's already picked. */
  const pick = (plan: GiftPlan) => update({ gifts: state.gifts === plan ? null : plan });

  const back = () => {
    const order: Step[] = ["what", "who", "gifts", "name"];
    let index = order.indexOf(state.step) - 1;
    // Skip the steps the occasion answered by itself.
    if (order[index] === "gifts" && ((state.audience === "everyone" && audiences.length === 1) || !asksGifts)) index -= 1;
    if (order[index] === "who" && audiences.length === 1) index -= 1;
    goTo(order[Math.max(index, 0)]);
  };

  // Leaving after typing something asks first: a link, Back, a reload or
  // closing the tab. Choices, like the occasion, are quick to make again, so
  // they don't count, and neither does what the picker filled in itself.
  const typed =
    (Boolean(state.name.trim()) && state.name !== myName) ||
    Boolean(state.linkUrl.trim()) ||
    Boolean(state.askEmail.trim()) ||
    Boolean(state.date) ||
    (Boolean(state.title.trim()) && state.title !== suggestedTitle(state));
  const { warning: leaveWarning, leave } = useUnsavedChangesWarning(typed && !saving);

  const make = async () => {
    if (!state.occasion || !state.audience || !state.gifts) return;
    setSaving(true);
    setError("");
    const result = await answerFrom(
      startAction({
        occasion: state.occasion,
        audience: state.audience,
        name: state.name,
        gifts: state.gifts,
        linkUrl: pickedList ? "" : state.linkUrl,
        registryId: pickedList?.id ?? "",
        askEmail: state.askEmail,
        ...(fromList ? { fromListId: fromList.id } : {}),
        title: state.title,
        date: state.date,
      }),
      "This may have been saved. Check your lists and events before you try again.",
    );
    if (result.error || !result.href) {
      setSaving(false);
      setError(result.error ?? "That didn't work. Try again.");
      return;
    }
    leave(result.href);
  };

  const stepIndex = steps.findIndex((s) => s.id === state.step);
  const fullFormHref = fromList ? `/dashboard/events/new?registry=${fromList.id}` : "/dashboard/events/new";

  // What the plan will make, for the last step.
  const summary: string[] = [];
  if (occasion && state.gifts) {
    summary.push(`An invitation with RSVPs: “${state.title || suggestedTitle(state)}”`);
    if (fromList) summary.push(`Your list “${fromList.title}”, linked to the invitation`);
    if (state.gifts === "new_list") {
      const whose = state.audience === "child" ? "Their" : "Your";
      summary.push(`${whose} ${occasion.list.noun}, “${listTitleFor(occasion, state.name)}”, linked to the invitation`);
      if (state.audience === "child") summary.push("You'll see what's reserved, since it's for your child");
    }
    if (state.gifts === "link") {
      summary.push(
        pickedList
          ? `Your list “${pickedList.title}”, linked to the invitation`
          : "The list you pasted, linked to the invitation. Its owners get an email.",
      );
    }
    if (state.gifts === "ask") summary.push(`An email to ${state.askEmail || "them"} asking for a ${occasion.list.noun}`);
    if (state.gifts === "exchange") summary.push("A Secret Santa draw. Set the budget and draw date next.");
    if (state.gifts === "everyone") {
      summary.push("Guests link their wishlists when they RSVP and see each other's");
    }
    if (state.gifts === "no_gifts") summary.push("Nothing about gifts on the invitation");
    if (state.gifts === "later" && asksGifts) summary.push("Nothing about gifts yet");
    // A potluck or a meal train always starts with its sheet, like a gift exchange with its draw.
    const startsSheet = Boolean(occasion.defaults && "signup" in occasion.defaults);
    if (state.gifts === "signup" || startsSheet) {
      summary.push(
        mealTrain
          ? state.date
            ? "A sign-up sheet with a dinner each day for a week. Guests pick a day, and only they see the drop-off address."
            : "A sign-up sheet. Add the days next. Guests pick a day, and only they see the drop-off address."
          : state.occasion === "potluck"
            ? "A sign-up sheet for mains, sides, desserts and drinks. Change the rows next."
            : "A sign-up sheet for things to bring. Change the rows next.",
      );
    }
    if ("defaults" in occasion && occasion.defaults && "askKids" in occasion.defaults) {
      summary.push("The RSVP asks how many children are coming");
    }
  }

  // Gift lists on their own. They come first, or after events from the Events tab.
  const listsSection = (
    <section aria-labelledby="plan-list" className="flex flex-col gap-4">
      <div>
        <h2 id="plan-list" className="text-xl font-semibold">
          {eventsFirst ? "Or make a gift list" : "Make a gift list"}
        </h2>
      </div>
      <div className="grid gap-2 sm:grid-cols-3">
        {LISTS_ON_THEIR_OWN.map(({ label, hint, href, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            className="flex items-start gap-3 rounded-xl border border-secondary px-4 py-3 transition outline-none hover:border-primary focus-visible:ring-2 focus-visible:ring-brand-solid"
          >
            <span
              aria-hidden="true"
              className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand-primary text-brand-tertiary"
            >
              <Icon className="size-4" />
            </span>
            <span className="flex flex-col gap-0.5">
              <span className="font-semibold text-primary">{label}</span>
              <span className="text-sm text-tertiary">{hint}</span>
            </span>
          </Link>
        ))}
      </div>
    </section>
  );

  return (
    <div className="flex flex-col gap-6">
      {state.step !== "what" && (
        <ol aria-label="Steps" className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
          {steps.map((s, index) => (
            <li
              key={s.id}
              aria-current={s.id === state.step ? "step" : undefined}
              className={cx(
                "flex items-center gap-1.5",
                index === stepIndex ? "font-semibold text-primary" : index < stepIndex ? "text-secondary" : "text-tertiary",
              )}
            >
              <span
                aria-hidden="true"
                className={cx(
                  "flex size-5 items-center justify-center rounded-full text-xs",
                  index <= stepIndex ? "bg-brand-solid text-primary_on-brand" : "border border-secondary",
                )}
              >
                {index < stepIndex ? <Check className="size-3" /> : index + 1}
              </span>
              {s.label}
            </li>
          ))}
        </ol>
      )}

      {state.step === "what" && !eventsFirst && !fromList && listsSection}

      {state.step === "what" && (
        <section aria-labelledby="plan-what" className="flex flex-col gap-4">
          <div>
            <h2 id="plan-what" className="text-xl font-semibold">
              {fromList ? "What's the occasion?" : eventsFirst ? "Plan an event" : "Or plan an event"}
            </h2>
          </div>
          <div className="flex flex-col gap-4">
            {OCCASION_GROUPS.map((group, index) => (
              <div key={group.label} role="group" aria-labelledby={`plan-group-${index}`} className="flex flex-col gap-2">
                <h3 id={`plan-group-${index}`} className="text-sm font-medium text-tertiary">
                  {group.label}
                </h3>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
                  {group.ids.map((id) => {
                    const o = occasionFor(id);
                    const theme = themeForTint(o.tint);
                    return (
                      <button
                        key={id}
                        type="button"
                        aria-pressed={state.occasion === id}
                        onClick={() => chooseOccasion(id)}
                        className={cx(
                          "flex min-h-14 cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-left text-sm font-medium text-primary transition outline-none focus-visible:ring-2 focus-visible:ring-brand-solid",
                          state.occasion === id ? "border-brand-solid" : "border-secondary hover:border-primary",
                        )}
                      >
                        <span aria-hidden="true" className={cx("size-3 shrink-0 rounded-full", theme.bg)} />
                        {o.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {state.step === "what" && eventsFirst && !fromList && listsSection}

      {state.step === "who" && occasion && (
        <section aria-labelledby="plan-who" className="flex flex-col gap-4">
          <h2 id="plan-who" className="text-xl font-semibold">
            Who&apos;s the {occasion.label.toLowerCase()} for?
          </h2>
          <div className="grid gap-2 sm:grid-cols-2">
            {audiences.map((audience) => (
              <Choice
                key={audience}
                selected={state.audience === audience}
                onClick={() => chooseAudience(audience)}
                label={AUDIENCE_LABELS[audience]}
              />
            ))}
          </div>
          {nameLabel && (
            <Input
              label={nameLabel}
              value={state.name}
              onChange={(name) => update({ name })}
              maxLength={100}
              placeholder={state.audience === "us" ? 'e.g., "Alex & Sam"' : 'e.g., "Remi"'}
              className="sm:max-w-sm"
            />
          )}
        </section>
      )}

      {state.step === "gifts" && occasion && (
        <section aria-labelledby="plan-gifts" className="flex flex-col gap-4">
          <div>
            <h2 id="plan-gifts" className="text-xl font-semibold">
              How do gifts work?
            </h2>
          </div>
          {/* Gift lists first, large. Everything else after them, smaller. */}
          <div className={cx("grid gap-2", giftRows.main.length === 3 ? "sm:grid-cols-3" : "sm:grid-cols-2")}>
            {giftRows.main.map((plan) => {
              const { label, hint } = giftPlanLabel(plan, state.audience!, occasion, pickableLists.length > 0);
              return (
                <Choice
                  key={plan}
                  selected={state.gifts === plan}
                  onClick={() => pick(plan)}
                  label={label}
                  hint={hint}
                  icon={PLAN_ICONS[plan]}
                />
              );
            })}
          </div>
          {state.gifts === "link" && pickableLists.length > 0 && (
            <div className="flex flex-col gap-4">
              {/* Each list as a small copy of its page, so it's easy to tell apart. */}
              <div className="flex flex-col gap-1.5">
                <p id="plan-your-lists" className="text-sm font-medium text-secondary">
                  Your lists
                </p>
                <div role="radiogroup" aria-labelledby="plan-your-lists" className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {pickableLists.map((list) => (
                    <ListPickCard
                      key={list.id}
                      title={list.title}
                      look={list.look}
                      selected={state.registryId === list.id}
                      onSelect={() => update({ registryId: list.id, linkUrl: "" })}
                    />
                  ))}
                </div>
              </div>
              <Input
                className="sm:max-w-lg"
                label="Or paste a link to anyone's list"
                value={state.linkUrl}
                onChange={(linkUrl) => update({ linkUrl, registryId: "" })}
                placeholder="regibee.com/r/remi-and-max-1a2b"
                hint="Guests will see the list, and its owners get an email."
              />
            </div>
          )}
          {state.gifts === "link" && pickableLists.length === 0 && (
            <Input
              label="Link to the list"
              value={state.linkUrl}
              onChange={(linkUrl) => update({ linkUrl })}
              placeholder="regibee.com/r/remi-and-max-1a2b"
              hint="Guests will see the list, and its owners get an email."
              className="sm:max-w-lg"
            />
          )}
          {state.gifts === "ask" && (
            <Input
              label={`${state.name.trim() || "Their"}${state.name.trim() ? "'s" : ""} email`}
              type="email"
              value={state.askEmail}
              onChange={(askEmail) => update({ askEmail })}
              autoComplete="off"
              hint={`We'll email them a link to make a ${occasion.list.noun}.`}
              className="sm:max-w-lg"
            />
          )}
          {giftRows.other.length > 0 && (
            <div role="group" aria-labelledby="plan-gifts-other" className="flex flex-col gap-2">
              <p id="plan-gifts-other" className="text-sm font-medium text-tertiary">
                Or
              </p>
              <div className="grid gap-2 sm:grid-cols-3">
                {giftRows.other.map((plan) => {
                  const { label, hint } = giftPlanLabel(plan, state.audience!, occasion);
                  return (
                    <Choice
                      key={plan}
                      compact
                      selected={state.gifts === plan}
                      onClick={() => pick(plan)}
                      label={label}
                      hint={hint}
                    />
                  );
                })}
              </div>
            </div>
          )}
        </section>
      )}

      {state.step === "name" && occasion && (
        <section aria-labelledby="plan-name" className="flex flex-col gap-4">
          <h2 id="plan-name" className="text-xl font-semibold">
            Name your event
          </h2>
          <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_200px]">
            <Input
              label="Event name"
              value={state.title}
              onChange={(title) => update({ title })}
              maxLength={120}
              placeholder={occasion.titlePlaceholder}
            />
            <Input
              label={mealTrain ? "First day (optional)" : "Date (optional)"}
              type="date"
              value={state.date}
              onChange={(date) => update({ date })}
            />
          </div>
          {summary.length > 0 && (
            <div className="rounded-xl bg-secondary p-4">
              <p className="text-sm font-medium text-primary">This makes:</p>
              <ul className="mt-1 flex flex-col gap-1 text-sm text-secondary">
                {summary.map((line) => (
                  <li key={line} className="flex items-start gap-2">
                    <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-mint-700 dark:text-mint-300" />
                    {line}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {state.gifts === "ask" && state.occasion && (
            <PreviewEmailButton
              to={state.askEmail.trim()}
              email={() =>
                previewListRequest({
                  occasion: state.occasion!,
                  name: state.name,
                  title: state.title,
                  date: state.date,
                })
              }
            />
          )}
        </section>
      )}

      {error && (
        <p role="alert" className="text-sm text-error-primary">
          {error}
        </p>
      )}

      {state.step !== "what" && (
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" onClick={back} disabled={saving}>
            <span className="inline-flex items-center gap-1.5">
              <ArrowLeft className="size-4" />
              Back
            </span>
          </Button>
          {state.step === "who" && <Button onClick={afterWho}>Next</Button>}
          {state.step === "gifts" && <Button onClick={afterGifts}>{giftsPicked ? "Next" : "Skip"}</Button>}
          {state.step === "name" && (
            <Button onClick={make} disabled={saving || !state.title.trim()}>
              <span className="inline-flex items-center gap-1.5">
                {saving && <Loader2 className="size-4 animate-spin" />}
                {saving ? "Making it…" : "Make the event"}
              </span>
            </Button>
          )}
        </div>
      )}

      <p className="border-t border-secondary pt-4 text-sm text-tertiary">
        Or{" "}
        <Link href={fullFormHref} className="font-medium text-brand-tertiary hover:underline">
          use the full event form
        </Link>
        .
      </p>
      {leaveWarning}
    </div>
  );
}
