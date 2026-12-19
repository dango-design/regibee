"use client";

// The ready-made plan for a baby shower (src/lib/shower-plan.ts), on the
// Planning tab. Every choice is already made, so the whole plan shows at once
// and a host can use it as it is. Changing a choice changes the plan beside it.
// Nothing is saved until they use it.
//
// Later, "Change the plan" on the Summary opens it again with the choices it
// has. What the hosts changed or finished since then stays (src/lib/ready-plan.ts).

import { useMemo, useState, type ReactNode } from "react";
import { CalendarCheck, Check, Clock, PartyPopper, ShoppingBasket, Utensils } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { Input } from "@/components/base/input/input";
import { SegmentedControl } from "@/components/segmented-control";
import { cx } from "@/lib/utils/cx";
import { eventScene, sceneOnCard, scenePicture } from "@/lib/event-scenes";
import { formatClock, formatDollars, formatPlanDate, likelyTotal, sortByDue, sortSchedule, timingLabel, type EventPlan } from "@/lib/event-planning";
import {
  COOKING_OPTIONS,
  GIFTS_OPTIONS,
  HOURS_OPTIONS,
  MENU_OPTIONS,
  PLACE_OPTIONS,
  PLANNER_OPTIONS,
  SHOWER_ACTIVITIES,
  SHOWER_THEMES,
  showerPlan,
  usualActivities,
  type ShowerChoices,
} from "@/lib/shower-plan";
import { ACTIVITY_KINDS, activityLength } from "./activities";
import { roughly } from "./costs";
import { Card, chipClass, usePlan, type ReadyPlanContext } from "./shared";
import { ThemeColors } from "./theme";

const FOOD_GROUP = "Food and drinks";

export function ReadyPlanSetup({ ready }: { ready: ReadyPlanContext }) {
  const { go } = usePlan();
  const changing = ready.choices !== null;
  const [choices, setChoices] = useState<ShowerChoices>(ready.start);
  // Side by side on a wide screen. On a narrow one, the plan comes first, and
  // the choices first for someone who came to change them.
  const [view, setView] = useState<"plan" | "choices">(changing ? "choices" : "plan");
  const set = (change: Partial<ShowerChoices>) => setChoices((now) => ({ ...now, ...change }));

  const plan = useMemo(() => ready.preview(choices), [ready, choices]);
  const over = useMemo(() => showerPlan(choices).over, [choices]);
  const likely = likelyTotal(plan);

  return (
    <section aria-label="Ready-made plan" className="flex flex-col gap-6">
      <div>
        <h2 className="font-display text-2xl font-semibold text-primary">{changing ? "Change the plan" : "Your shower, already planned"}</h2>
        <p className="text-secondary">
          {changing ? "What you've edited, finished or given to someone stays." : "Use it as it is, or change anything first. You can edit every part later."}
        </p>
      </div>

      <SegmentedControl
        label="Show"
        hideLabel
        className="lg:hidden"
        options={[
          { value: "plan", label: "The plan" },
          { value: "choices", label: "Choices" },
        ]}
        value={view}
        onChange={setView}
      />
      <div className="grid items-start gap-6 lg:grid-cols-[22rem_minmax(0,1fr)] xl:grid-cols-[26rem_minmax(0,1fr)]">
        <div className={cx(view !== "choices" && "max-lg:hidden")}>
          <Choices choices={choices} set={set} over={over} />
        </div>
        <div className={cx("min-w-0", view !== "plan" && "max-lg:hidden")}>
          <Preview plan={plan} choices={choices} />
        </div>
      </div>

      <div className="sticky bottom-0 z-10 -mx-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-secondary bg-primary px-4 py-3 sm:bottom-4 sm:mx-0 sm:rounded-2xl sm:border sm:shadow-lg">
        <p className="text-sm text-secondary">
          {plan.todos.filter((t) => t.status !== "done").length} to-dos · {plan.supplies.length} supplies
          {likely > 0 && (
            <>
              {" · "}
              <span className="font-semibold text-primary">about {formatDollars(roughly(likely))}</span>
            </>
          )}
        </p>
        <div className="flex items-center gap-2 max-sm:w-full max-sm:*:flex-1">
          {/* From scratch, the other parts are there to fill in, and the plan stays on offer here. */}
          <Button variant="outline" onClick={() => go(changing ? "summary" : "todos")}>
            {changing ? "Cancel" : "Start from scratch"}
          </Button>
          <Button
            onClick={() => {
              ready.use(choices);
              go("summary");
            }}
          >
            {changing ? "Update the plan" : "Use this plan"}
          </Button>
        </div>
      </div>
    </section>
  );
}

// ── The choices ──────────────────────────────────────────────

function Choices({ choices, set, over }: { choices: ShowerChoices; set: (change: Partial<ShowerChoices>) => void; over: number }) {
  // What's typed, so the field can be empty while someone types a new number.
  const [typed, setTyped] = useState(String(choices.people));
  const restaurant = choices.place === "restaurant";

  // A longer or shorter party gets the usual activities for it, until a host picks their own.
  const setHours = (value: string) => {
    const hours = Number(value) as ShowerChoices["hours"];
    const usual = JSON.stringify(choices.activities) === JSON.stringify(usualActivities(choices.hours));
    set({ hours, ...(usual && { activities: usualActivities(hours) }) });
  };

  return (
    <div className="flex flex-col gap-5 rounded-2xl border border-secondary bg-primary p-4 sm:p-5">
      <Input
        label="How many people"
        type="number"
        inputMode="numeric"
        value={typed}
        onChange={(value) => {
          setTyped(value);
          const people = Math.round(Number(value));
          if (people >= 2 && people <= 200) set({ people });
        }}
        onBlur={() => setTyped(String(choices.people))}
        className="max-w-40"
      />
      <Chips label="Who's planning it" options={PLANNER_OPTIONS} value={choices.planner} onChange={(planner) => set({ planner })} />
      <Chips label="Where" options={PLACE_OPTIONS} value={choices.place} onChange={(place) => set({ place })} />
      <SegmentedControl label="How long" options={HOURS_OPTIONS} value={String(choices.hours) as "2" | "3" | "4"} onChange={setHours} />
      <Chips label="Food" options={MENU_OPTIONS} value={choices.menu} onChange={(menu) => set({ menu })} />
      {!restaurant && (
        <div className="flex flex-col gap-3">
          <SegmentedControl label="Who makes it" options={COOKING_OPTIONS} value={choices.cooking} onChange={(cooking) => set({ cooking })} />
          {choices.cooking === "potluck" && (
            <Checkbox
              label="Put the dishes on the sign-up sheet"
              hint="Guests see it on the invitation."
              isSelected={choices.dishSignup}
              onChange={(dishSignup) => set({ dishSignup })}
            />
          )}
        </div>
      )}
      <SegmentedControl label="Opening gifts" options={GIFTS_OPTIONS} value={choices.gifts} onChange={(gifts) => set({ gifts })} />

      <div className="flex flex-col gap-1.5">
        <span aria-hidden="true" className="text-sm font-medium text-secondary">
          Theme
        </span>
        <div role="group" aria-label="Theme" className="grid grid-cols-2 gap-2">
          {SHOWER_THEMES.map((theme) => {
            const on = theme.id === choices.theme;
            const scene = eventScene(theme.scene);
            // The part of the picture with the moon or the animals in it.
            const at = scene && sceneOnCard(scene);
            return (
              <button
                key={theme.id}
                type="button"
                aria-pressed={on}
                onClick={() => set({ theme: theme.id })}
                className={cx(
                  "flex cursor-pointer flex-col overflow-hidden rounded-xl border text-left",
                  on ? "border-brand ring-1 ring-brand" : "border-secondary hover:border-primary",
                )}
              >
                {scene ? (
                  // eslint-disable-next-line @next/next/no-img-element -- a scene's own file, already small
                  <img src={scenePicture(scene.id, "small")} alt="" className="h-16 w-full object-cover" style={{ objectPosition: `${at!.left} ${at!.top}` }} />
                ) : (
                  <span className="flex h-16 w-full">
                    {theme.colors.map((color) => (
                      <span key={color} className="h-full flex-1" style={{ backgroundColor: color }} />
                    ))}
                  </span>
                )}
                <span className={cx("flex items-center gap-1 px-2.5 py-2 text-sm", on ? "font-semibold text-brand-secondary" : "text-secondary")}>
                  <span className="min-w-0 flex-1 truncate">{theme.name}</span>
                  {on && <Check aria-hidden="true" className="size-4 shrink-0 max-sm:hidden" />}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1.5 text-sm font-medium text-secondary">Activities</legend>
        {ACTIVITY_KINDS.map(({ kind, label }) => (
          <div key={kind} role="group" aria-label={label} className="flex flex-wrap items-center gap-2">
            <span aria-hidden="true" className="w-full text-xs text-tertiary">
              {label}
            </span>
            {SHOWER_ACTIVITIES.filter((a) => a.kind === kind).map((activity) => {
              const on = choices.activities.includes(activity.id);
              if (activity.withGifts && choices.gifts !== "open") return null;
              return (
                <button
                  key={activity.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => set({ activities: on ? choices.activities.filter((id) => id !== activity.id) : [...choices.activities, activity.id] })}
                  className={chipClass(on)}
                >
                  {activity.name}
                </button>
              );
            })}
          </div>
        ))}
        {over > 0 && (
          <p role="status" className="text-sm font-medium text-warning-primary">
            This runs about {over} minutes over. Drop an activity or make the party longer.
          </p>
        )}
        <Checkbox label="Favors for guests to take home" isSelected={choices.favors} onChange={(favors) => set({ favors })} />
      </fieldset>
    </div>
  );
}

/** A few choices that don't fit a segmented control, with one picked. */
function Chips<T extends string>({ label, options, value, onChange }: { label: string; options: { value: T; label: string }[]; value: T; onChange: (value: T) => void }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span aria-hidden="true" className="text-sm font-medium text-secondary">
        {label}
      </span>
      <div role="group" aria-label={label} className="flex flex-wrap gap-2">
        {options.map((option) => (
          <button key={option.value} type="button" aria-pressed={value === option.value} onClick={() => onChange(option.value)} className={chipClass(value === option.value)}>
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

// ── The plan ─────────────────────────────────────────────────

const ICON = "size-4.5 text-tertiary";

function Preview({ plan, choices }: { plan: EventPlan; choices: ShowerChoices }) {
  const todos = sortByDue(plan.todos.filter((t) => t.status !== "done"));
  // With no date, the order the plan gave them is already by when.
  const dated = todos.every((t) => t.due);
  const ordered = dated ? todos : [...todos].sort((a, b) => (b.timing?.daysBefore ?? 0) - (a.timing?.daysBefore ?? 0));
  const groups = plan.groups.filter((group) => group !== FOOD_GROUP && plan.supplies.some((s) => s.group === group));
  const food = plan.supplies.filter((s) => s.group === FOOD_GROUP);
  const activities = SHOWER_ACTIVITIES.filter((a) => choices.activities.includes(a.id) && (!a.withGifts || choices.gifts === "open"));

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <Card title={plan.theme.name || "No theme yet"} action={<ThemeColors colors={plan.theme.colors} size="size-5" />}>
        {plan.theme.note && <p className="text-sm text-secondary">{plan.theme.note}</p>}
      </Card>

      {/* Two columns of their own heights, so a long one leaves no gap in the other. */}
      <div className="grid items-start gap-4 xl:grid-cols-2">
        <div className="flex flex-col gap-4">
          <Card icon={<CalendarCheck aria-hidden="true" className={ICON} />} title="To-dos">
            <Lines
              rows={ordered.map((todo) => ({ id: todo.id, at: todo.due ? formatPlanDate(todo.due) : todo.timing ? timingLabel(todo.timing.daysBefore) : "", text: todo.label }))}
              wide={!dated}
              show={8}
              all={`Show all ${ordered.length} to-dos`}
            />
          </Card>
          <Card icon={<Utensils aria-hidden="true" className={ICON} />} title={FOOD_GROUP}>
            <ul className="flex flex-col gap-1.5 text-sm">
              {food.map((supply) => (
                <li key={supply.id}>
                  <span className="text-primary">
                    {supply.label}
                    {supply.quantity !== null && <span className="text-tertiary"> × {supply.quantity}</span>}
                  </span>
                  {supply.note && <span className="block text-tertiary">{supply.note}</span>}
                </li>
              ))}
            </ul>
          </Card>
        </div>
        <div className="flex flex-col gap-4">
          <Card icon={<Clock aria-hidden="true" className={ICON} />} title="The day">
            <Lines rows={sortSchedule(plan.schedule).map((row) => ({ id: row.id, at: formatClock(row.time), text: row.label }))} />
          </Card>
          {activities.length > 0 && (
            <Card icon={<PartyPopper aria-hidden="true" className={ICON} />} title="Activities">
              <ul className="flex flex-col gap-2 text-sm">
                {activities.map((activity) => (
                  <li key={activity.id}>
                    <span className="text-primary">
                      {activity.name}
                      <span className="text-tertiary"> · {activityLength(activity)}</span>
                    </span>
                    <span className="block text-secondary">{activity.about}</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      </div>
      <Card icon={<ShoppingBasket aria-hidden="true" className={ICON} />} title="Supplies">
        <dl className="flex flex-col gap-2 text-sm">
          {groups.map((group) => (
            <div key={group}>
              <dt className="font-medium text-primary">{group}</dt>
              <dd className="text-secondary">
                {plan.supplies
                  .filter((s) => s.group === group)
                  .map((s) => `${s.label}${s.quantity !== null && s.quantity > 1 ? ` (${s.quantity})` : ""}`)
                  .join(", ")}
              </dd>
            </div>
          ))}
        </dl>
      </Card>
      {plan.notes.length > 0 && (
        <Card title="Good to know">
          <ul className="grid gap-4 text-sm sm:grid-cols-2">
            {plan.notes.map((note) => (
              <li key={note.id}>
                <h4 className="font-medium text-primary">{note.title}</h4>
                <p className="whitespace-pre-line text-secondary">{note.body}</p>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}

/** Dates or times with what happens, the first few until someone asks for the rest. */
function Lines({ rows, show, all, wide = false }: { rows: { id: string; at: string; text: ReactNode }[]; show?: number; all?: string; wide?: boolean }) {
  const [open, setOpen] = useState(false);
  const few = show !== undefined && !open && rows.length > show + 2;
  return (
    <>
      <ul className="flex flex-col gap-1.5 text-sm">
        {(few ? rows.slice(0, show) : rows).map((row) => (
          <li key={row.id} className="flex items-baseline gap-3">
            <span className={cx("shrink-0 text-tertiary tabular-nums", wide ? "w-28" : "w-16")}>{row.at}</span>
            <span className="min-w-0 text-primary">{row.text}</span>
          </li>
        ))}
      </ul>
      {few && (
        <button type="button" onClick={() => setOpen(true)} className="cursor-pointer self-start text-sm font-medium text-brand-tertiary hover:underline max-sm:min-h-11">
          {all}
        </button>
      )}
    </>
  );
}
