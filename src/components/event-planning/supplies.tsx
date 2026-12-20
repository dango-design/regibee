"use client";

// The supplies on the Planning tab: the things the party needs, under
// headings the hosts choose. Ticking one means it's got. Opening a row shows
// where it comes from, who brings it and what it cost. Beside the list, rental
// companies' prices, once something is rented.

import { useEffect, useState } from "react";
import { ExternalLink, FolderInput, ListTodo, Plus, Sparkles, Store, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RowActionsMenu } from "@/components/row-actions-menu";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { cx } from "@/lib/utils/cx";
import {
  SUPPLY_SOURCES,
  formatDollars,
  newSupply,
  newTodo,
  openTodosFor,
  quoteTotal,
  rentedSupplies,
  shortName,
  sourceLabel,
  suppliedBy,
  supplyGroups,
  supplyNeedsSomeone,
  type RentalQuote,
  type Supply,
} from "@/lib/event-planning";
import { SUPPLY_SUGGESTIONS, dueLabel, notYet, readSupply } from "@/lib/plan-quick-add";
import { AskGuestsChip, ChipPopover, CostChip, CountChip, LineField, NoteField, Option, PersonChip, QuickAdd, Suggestions, chip, useStopAsking } from "./controls";
import { EmptyList, LIST, OpenRow, ROW_BUTTON, ROW_OPEN, Row } from "./rows";
import { Card, GuestsBadge, HeadcountNotice, SectionTop, WhoseFilter, newId, signupFor, signupGoes, usePlan, type ListFilter } from "./shared";

const EMPTY_TEXT: Record<ListFilter, string> = {
  all: "No supplies yet.",
  mine: "You aren't bringing anything yet.",
  open: "Everything has someone.",
};

/** The supplies the filter shows. */
export function useShownSupplies(): Supply[] {
  const { plan, me, filter, signupRows } = usePlan();
  return plan.supplies.filter((supply) =>
    filter === "mine" ? supply.who === me : filter === "open" ? supplyNeedsSomeone(supply, plan.todos, signupFor(supply, signupRows)) : true,
  );
}

/** Changes to one supply. */
export function useSupplies() {
  const { plan, update, askRemove, signupRows, go } = usePlan();
  const stopAsking = useStopAsking();
  const patch = (id: string, change: Partial<Supply>) => update((p) => ({ ...p, supplies: p.supplies.map((s) => (s.id === id ? { ...s, ...change } : s)) }));
  return {
    patch,
    ask: (supply: Supply, asking: boolean) =>
      asking
        ? patch(supply.id, { askGuests: true, who: null })
        : stopAsking(supply.label, signupFor(supply, signupRows), () => patch(supply.id, { askGuests: false })),
    addTodo: (supply: Supply) => {
      const verb = supply.source === "rent" ? "Book" : supply.source === "borrow" ? "Pick up" : "Get";
      const todo = { ...newTodo(`${verb} the ${supply.label.toLowerCase()}`, newId()), supplyIds: [supply.id] };
      update((p) => ({ ...p, todos: [...p.todos, todo] }));
      go("todos", todo.id);
    },
    remove: (supply: Supply) =>
      askRemove({
        title: `Remove "${supply.label}"?`,
        description: [
          signupGoes(signupFor(supply, signupRows), supply.askGuests) || "It comes off the supplies, and off any to-do that covers it.",
          plan.things.some((t) => t.supplyId === supply.id) && "It comes off the map too.",
        ]
          .filter(Boolean)
          .join(" "),
        // Rows that named it are left as they are: the plan drops a link to a supply that's gone when it's read.
        onConfirm: () =>
          update((p) => ({
            ...p,
            supplies: p.supplies.filter((s) => s.id !== supply.id),
            // A section stays after its last supply goes, until the host removes it.
            groups: supplyGroups(p),
          })),
      }),
    // The section it left stays too.
    move: (supply: Supply, group: string) => update((p) => ({ ...p, groups: supplyGroups(p), supplies: p.supplies.map((s) => (s.id === supply.id ? { ...s, group } : s)) })),
    groups: supplyGroups(plan),
  };
}

export type SupplyActions = ReturnType<typeof useSupplies>;

function SupplySuggestions() {
  const { plan, update, count } = usePlan();
  return (
    <Suggestions
      label="Supplies to add"
      items={notYet(SUPPLY_SUGGESTIONS, plan.supplies).map((s) => s.label)}
      onAdd={(item) => {
        const found = SUPPLY_SUGGESTIONS.find((s) => s.label === item)!;
        const each = found.perGuest && count.coming > 0;
        update((p) => ({ ...p, supplies: [...p.supplies, { ...newSupply(found.group, item, newId()), ...(each && { quantity: count.coming, perGuest: true }) }] }));
      }}
    />
  );
}

export function PlanSupplies() {
  const { plan, update, askRemove, ready, opened, clearOpened, filter, me, canEdit } = usePlan();
  const actions = useSupplies();
  const [open, setOpen] = useState<string | null>(null);
  const [naming, setNaming] = useState(false);

  // A link from a to-do or the Summary opens its supply.
  useEffect(() => {
    if (!opened || !plan.supplies.some((s) => s.id === opened)) return;
    setOpen(opened);
    clearOpened();
  }, [opened, plan.supplies, clearOpened]);

  const shown = useShownSupplies();
  const got = plan.supplies.filter((s) => s.got).length;
  const quoting = rentedSupplies(plan.supplies).length > 0 || plan.quotes.length > 0;

  const add = (group: string, text: string, plain: boolean) => {
    const typed = plain ? { label: text, quantity: null, cost: null } : readSupply(text);
    update((p) => ({ ...p, supplies: [...p.supplies, { ...newSupply(group, typed.label, newId()), quantity: typed.quantity, cost: typed.cost, who: filter === "mine" ? me : null }] }));
  };

  return (
    <section aria-label="Supplies" className="flex flex-col gap-5">
      <SectionTop title="Supplies" sub={plan.supplies.length > 0 ? `${got} of ${plan.supplies.length} got` : undefined}>
        {plan.supplies.length > 0 && <WhoseFilter />}
        {ready && (
          <Button variant="outline" onClick={ready.openActivities}>
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="size-4" />
              Activity ideas
            </span>
          </Button>
        )}
      </SectionTop>
      <HeadcountNotice />

      <div className={cx("grid items-start gap-8", quoting ? "lg:grid-cols-[minmax(0,1fr)_24rem]" : "max-w-3xl")}>
        <div className="flex min-w-0 flex-col gap-6">
          {actions.groups.map((group) => {
            const rows = shown.filter((s) => s.group === group);
            if (filter !== "all" && rows.length === 0) return null;
            const left = rows.filter((s) => !s.got).length;
            return (
              <div key={group} className="flex flex-col gap-2">
                <div className="flex min-h-6 items-center justify-between gap-2">
                  <h3 className="flex items-baseline gap-2 text-sm font-semibold text-secondary">
                    {group}
                    {rows.length > 0 && <span className="font-normal text-tertiary">{left === 0 ? "All got" : `${left} to get`}</span>}
                  </h3>
                  {/* A section with supplies goes when its last one does. An empty one is only in the list of sections. */}
                  {filter === "all" && rows.length === 0 && (
                    <RowActionsMenu
                      label={`More actions for ${group}`}
                      actions={[{ id: "remove", label: "Remove section", icon: Trash2, destructive: true }]}
                      onAction={() =>
                        askRemove({
                          title: `Remove "${group}"?`,
                          description: "The section has no supplies.",
                          onConfirm: () => update((p) => ({ ...p, groups: p.groups.filter((g) => g !== group) })),
                        })
                      }
                    />
                  )}
                </div>
                <ul aria-label={group} className={LIST}>
                  {rows.map((supply) =>
                    open === supply.id ? (
                      <OpenSupply key={supply.id} supply={supply} actions={actions} onClose={() => setOpen(null)} />
                    ) : (
                      <SupplyRow key={supply.id} supply={supply} actions={actions} onOpen={() => setOpen(supply.id)} />
                    ),
                  )}
                  {filter !== "open" && (
                    <li>
                      <QuickAdd label={`Add to ${group}`} hint="12 plates" read={supplyParts} onAdd={(text, plain) => add(group, text, plain)} />
                    </li>
                  )}
                </ul>
              </div>
            );
          })}

          {shown.length === 0 && (filter !== "all" || actions.groups.length === 0) && (
            <EmptyList text={EMPTY_TEXT[filter]}>{filter === "all" && canEdit && <SupplySuggestions />}</EmptyList>
          )}

          {filter === "all" &&
            (naming || actions.groups.length === 0 ? (
              <div className="rounded-xl border border-secondary bg-primary">
                <QuickAdd
                  label="Add a section, like Decorations"
                  autoFocus={naming}
                  onAdd={(name) => {
                    update((p) => ({ ...p, groups: supplyGroups({ groups: [...supplyGroups(p), name], supplies: [] }) }));
                    setNaming(false);
                  }}
                />
              </div>
            ) : (
              <Button variant="ghost" className="self-start" onClick={() => setNaming(true)}>
                <span className="inline-flex items-center gap-1.5">
                  <Plus className="size-4" />
                  Add a section
                </span>
              </Button>
            ))}
        </div>

        {quoting && <RentalQuotes />}
      </div>
    </section>
  );
}

function supplyParts(text: string) {
  const typed = readSupply(text);
  return [
    ...(typed.quantity !== null ? [{ key: "count", text: `× ${typed.quantity}` }] : []),
    ...(typed.cost !== null ? [{ key: "cost", text: formatDollars(typed.cost) }] : []),
  ];
}

function GotTick({ supply, actions, className }: { supply: Supply; actions: SupplyActions; className?: string }) {
  return (
    <Checkbox
      aria-label={`Got ${supply.label}`}
      size="md"
      isSelected={supply.got}
      onChange={(got) => actions.patch(supply.id, { got })}
      className={cx("relative z-1 shrink-0 transition-transform duration-150 after:absolute after:-inset-2.5 active:scale-90", className)}
    />
  );
}

export function SupplyRow({ supply, actions, onOpen }: { supply: Supply; actions: SupplyActions; onOpen: () => void }) {
  const { plan, me, label, hosts, count, signupRows } = usePlan();
  const signup = signupFor(supply, signupRows);
  // Nobody brings it, but someone has a to-do for it.
  const through = supply.who || supply.got ? [] : suppliedBy(supply, plan.todos);
  const short = !supply.got && supply.perGuest && supply.quantity !== null && supply.quantity < count.coming && supply.source !== "place";
  const guess = supply.estimate && !supply.askGuests && (supply.source === "buy" || supply.source === "rent" || supply.source === null);
  const details = [
    sourceLabel(supply.source),
    supply.cost
      ? `${formatDollars(supply.cost)}${supply.paidBy ? `, ${supply.paidBy === me ? "you" : shortName(supply.paidBy, label(supply.paidBy))} paid` : ""}`
      : guess && `about ${formatDollars(supply.estimate!)}`,
    supply.note,
  ].filter(Boolean);
  return (
    <Row>
      <GotTick supply={supply} actions={actions} className="mt-2 max-sm:mt-3" />
      <div className="flex min-h-9 min-w-0 flex-1 flex-col justify-center gap-0.5 max-sm:min-h-11">
        <button type="button" data-row={supply.id} onClick={onOpen} className={ROW_OPEN}>
          <span className={cx("font-medium transition-colors duration-200", supply.got ? "text-tertiary line-through" : "text-primary")}>{supply.label}</span>
          {supply.quantity !== null && <span className="text-tertiary"> × {supply.quantity}</span>}
        </button>
        {!supply.got && (details.length > 0 || short) && (
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 text-sm text-tertiary">
            {details.length > 0 && <span className="max-w-full truncate">{details.join(" · ")}</span>}
            {short && (
              <span className="text-warning-primary">
                {count.coming - supply.quantity!} short ·{" "}
                <button
                  type="button"
                  onClick={() => actions.patch(supply.id, { quantity: count.coming })}
                  className={cx(ROW_BUTTON, "cursor-pointer rounded-sm font-medium underline outline-focus-ring after:absolute after:-inset-2 focus-visible:outline-2")}
                >
                  Make it {count.coming}
                </button>
              </span>
            )}
          </div>
        )}
      </div>
      {signup ? (
        <span className="shrink-0 self-center">
          <GuestsBadge row={signup} />
        </span>
      ) : (
        supply.source !== "place" &&
        (supply.who || through.length > 0 || (!supply.got && hosts.length > 1)) && (
          <PersonChip
            action="Who brings it"
            what={supply.label}
            value={supply.who ? [supply.who] : through}
            onChange={(who) => actions.patch(supply.id, { who: who[0] ?? null })}
            compact
          />
        )
      )}
    </Row>
  );
}

function OpenSupply({ supply, actions, onClose }: { supply: Supply; actions: SupplyActions; onClose: () => void }) {
  const { plan, label, signupRows, go, today } = usePlan();
  const set = (change: Partial<Supply>) => actions.patch(supply.id, change);
  const todos = openTodosFor(supply.id, plan.todos);
  return (
    <OpenRow
      id={supply.id}
      label={supply.label}
      onClose={onClose}
      menuLabel={`More actions for ${supply.label}`}
      actions={[
        { id: "todo", label: "Add a to-do for this", icon: ListTodo },
        { id: "remove", label: "Remove", icon: Trash2, destructive: true },
      ]}
      onAction={(id) => (id === "todo" ? actions.addTodo(supply) : actions.remove(supply))}
    >
      <div className="flex items-start gap-3">
        <GotTick supply={supply} actions={actions} className="mt-1" />
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <LineField label="Supply" value={supply.label} onSave={(name) => set({ label: name })} onEnter={onClose} required maxLength={100} className="text-lg font-semibold sm:text-md" />
          <NoteField label="Note" value={supply.note ?? ""} onSave={(note) => set({ note: note || null })} placeholder="Add a note" maxLength={500} className="text-secondary" />
        </div>
      </div>
      <div className="flex flex-wrap gap-2 sm:pl-8">
        <CountChip what={supply.label} quantity={supply.quantity} perGuest={supply.perGuest} onChange={set} />
        {supply.source === "place" ? (
          <span className="inline-flex min-h-8 items-center text-sm text-tertiary max-sm:min-h-11">Comes with the place</span>
        ) : (
          <SourceChip supply={supply} onChange={(source) => set({ source })} />
        )}
        {!supply.askGuests && supply.source !== "place" && (
          <PersonChip action="Who brings it" what={supply.label} value={supply.who ? [supply.who] : []} onChange={(who) => set({ who: who[0] ?? null })} />
        )}
        <CostChip what={supply.label} cost={supply.cost} estimate={supply.estimate} paidBy={supply.paidBy} onChange={set} />
        <AskGuestsChip what={supply.label} help="Ask guests to bring it" asking={supply.askGuests} signup={signupFor(supply, signupRows)} onAsk={(ask) => actions.ask(supply, ask)} />
        {actions.groups.length > 1 && (
          <ChipPopover
            label={`${supply.label}: in ${supply.group}. Move it`}
            className={chip(false)}
            face={
              <>
                <FolderInput aria-hidden="true" className="size-4 shrink-0" />
                <span className="truncate">{supply.group}</span>
              </>
            }
          >
            {(close) =>
              actions.groups.map((group) => (
                <Option
                  key={group}
                  on={group === supply.group}
                  onPick={() => {
                    if (group !== supply.group) actions.move(supply, group);
                    close();
                  }}
                >
                  <span className="truncate">{group}</span>
                </Option>
              ))
            }
          </ChipPopover>
        )}
      </div>
      {todos.length > 0 && (
        <ul aria-label="To-dos for it" className="flex flex-col gap-1 sm:pl-8">
          {todos.map((todo) => (
            <li key={todo.id}>
              <button
                type="button"
                onClick={() => go("todos", todo.id)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-sm text-left text-sm text-secondary outline-focus-ring hover:underline focus-visible:outline-2 max-sm:min-h-11"
              >
                <ListTodo aria-hidden="true" className="size-3.5 shrink-0 text-fg-quaternary" />
                <span>
                  {todo.label}
                  <span className="text-tertiary">
                    {todo.due && ` · ${dueLabel(todo.due, today)}`}
                    {todo.who.length > 0 && ` · ${todo.who.map((key) => shortName(key, label(key))).join(", ")}`}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </OpenRow>
  );
}

function SourceChip({ supply, onChange }: { supply: Supply; onChange: (source: Supply["source"]) => void }) {
  const source = sourceLabel(supply.source);
  return (
    <ChipPopover
      label={source ? `${supply.label}: ${source}. Change where it comes from` : `${supply.label}: where it comes from`}
      className={chip(source !== null)}
      width="w-48"
      face={
        <>
          <Store aria-hidden="true" className="size-4 shrink-0" />
          {source ?? "Buy, rent, borrow"}
        </>
      }
    >
      {(close) =>
        SUPPLY_SOURCES.map((choice) => (
          <Option
            key={choice.value}
            on={supply.source === choice.value}
            onPick={() => {
              onChange(supply.source === choice.value ? null : choice.value);
              close();
            }}
          >
            {choice.label}
          </Option>
        ))
      }
    </ChipPopover>
  );
}

// ── Rental quotes ────────────────────────────────────────────

const CELL = "w-16 rounded-md border border-primary bg-primary px-1.5 py-1 text-right text-sm text-primary tabular-nums";

/** Each rental company's price for the supplies marked "Rent", and what each comes to. */
function RentalQuotes() {
  const { plan, update, askRemove } = usePlan();
  const rented = rentedSupplies(plan.supplies);

  const setQuote = (id: string, change: (quote: RentalQuote) => RentalQuote) =>
    update((p) => ({ ...p, quotes: p.quotes.map((q) => (q.id === id ? change(q) : q)) }));
  const setPrice = (quote: RentalQuote, supplyId: string, text: string) => {
    const amount = Number(text);
    setQuote(quote.id, (q) => {
      const prices = { ...q.prices };
      if (text.trim() === "" || !Number.isFinite(amount)) delete prices[supplyId];
      else prices[supplyId] = amount;
      return { ...q, prices };
    });
  };

  return (
    <Card title="Rental quotes">
      {rented.length === 0 ? (
        <p className="text-sm text-tertiary">Nothing is marked "Rent".</p>
      ) : (
        <div className="-mx-1 overflow-x-auto px-1">
          <table className="w-full text-sm">
            <thead>
              <tr className="align-bottom">
                <th scope="col" className="py-1 pr-2 text-left font-medium text-tertiary">
                  Price for one
                </th>
                {plan.quotes.map((quote) => (
                  <th key={quote.id} scope="col" className="min-w-24 px-1 py-1 text-right font-semibold text-primary">
                    <span className="inline-flex items-center gap-1">
                      {quote.link ? (
                        <a href={quote.link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 hover:underline">
                          {quote.name}
                          <ExternalLink aria-hidden="true" className="size-3 shrink-0 text-tertiary" />
                        </a>
                      ) : (
                        quote.name
                      )}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rented.map((supply) => (
                <tr key={supply.id} className="border-t border-secondary">
                  <th scope="row" className="py-1.5 pr-2 text-left font-normal text-secondary">
                    {supply.label}
                    {supply.quantity !== null && <span className="text-tertiary"> × {supply.quantity}</span>}
                  </th>
                  {plan.quotes.map((quote) => (
                    <td key={quote.id} className="px-1 py-1.5 text-right">
                      <input
                        aria-label={`${quote.name}: price for one of ${supply.label}`}
                        inputMode="decimal"
                        placeholder="$"
                        value={quote.prices[supply.id] ?? ""}
                        onChange={(e) => setPrice(quote, supply.id, e.target.value)}
                        className={CELL}
                      />
                    </td>
                  ))}
                </tr>
              ))}
              <tr className="border-t border-secondary">
                <th scope="row" className="py-1.5 pr-2 text-left font-normal text-secondary">
                  Delivery
                </th>
                {plan.quotes.map((quote) => (
                  <td key={quote.id} className="px-1 py-1.5 text-right">
                    <input
                      aria-label={`${quote.name}: delivery`}
                      inputMode="decimal"
                      placeholder="$"
                      value={quote.delivery ?? ""}
                      onChange={(e) => {
                        const amount = Number(e.target.value);
                        setQuote(quote.id, (q) => ({ ...q, delivery: e.target.value.trim() && Number.isFinite(amount) ? amount : null }));
                      }}
                      className={CELL}
                    />
                  </td>
                ))}
              </tr>
              <tr className="border-t border-primary">
                <th scope="row" className="py-2 pr-2 text-left font-semibold text-primary">
                  Total
                </th>
                {plan.quotes.map((quote) => {
                  const { total, missing } = quoteTotal(quote, rented);
                  return (
                    <td key={quote.id} className="px-1 py-2 text-right">
                      <span className="font-semibold text-primary tabular-nums">{formatDollars(total)}</span>
                      {missing > 0 && <span className="block text-xs text-warning-primary">{missing} not priced</span>}
                    </td>
                  );
                })}
              </tr>
              <tr>
                <td />
                {plan.quotes.map((quote) => {
                  const picked = plan.pickedQuote === quote.id;
                  return (
                    <td key={quote.id} className="px-1 pb-1 text-right">
                      <span className="inline-flex items-center gap-0.5">
                        <Button
                          variant={picked ? "default" : "outline"}
                          aria-pressed={picked}
                          onClick={() => update((p) => ({ ...p, pickedQuote: picked ? null : quote.id }))}
                        >
                          {picked ? "Using" : "Use"}
                        </Button>
                        <RowActionsMenu
                          label={`More actions for ${quote.name}`}
                          actions={[{ id: "remove", label: "Remove", icon: Trash2, destructive: true }]}
                          onAction={() =>
                            askRemove({
                              title: `Remove "${quote.name}"?`,
                              description: "Its prices go too.",
                              onConfirm: () =>
                                update((p) => ({
                                  ...p,
                                  quotes: p.quotes.filter((q) => q.id !== quote.id),
                                  pickedQuote: p.pickedQuote === quote.id ? null : p.pickedQuote,
                                })),
                            })
                          }
                        />
                      </span>
                    </td>
                  );
                })}
              </tr>
            </tbody>
          </table>
        </div>
      )}
      {plan.pickedQuote && (
        <div>
          <PersonChip
            action="Who pays"
            what="Rentals"
            value={plan.quotePaidBy ? [plan.quotePaidBy] : []}
            onChange={(who) => update((p) => ({ ...p, quotePaidBy: who[0] ?? null }))}
            hostsOnly
          />
        </div>
      )}
      <QuickAdd
        label="Add a rental company"
        className="-mx-4 -mb-4 border-t border-secondary"
        onAdd={(name) => update((p) => ({ ...p, quotes: [...p.quotes, { id: newId(), name, link: null, prices: {}, delivery: null }] }))}
      />
    </Card>
  );
}
