"use client";

// The supplies on the Planning tab: the things the party needs, where
// each comes from and who brings it. A supply shows the to-dos still open for
// it. Under the list, rental companies' prices for the rented ones.

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { ExternalLink, ListTodo, Pencil, Sparkles, Trash2, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RowActionsMenu } from "@/components/row-actions-menu";
import { SegmentedControl } from "@/components/segmented-control";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { Input } from "@/components/base/input/input";
import { TextArea } from "@/components/base/textarea/textarea";
import { cx } from "@/lib/utils/cx";
import {
  SUPPLY_SOURCES,
  formatDollars,
  formatPlanDate,
  newSupply,
  newTodo,
  openTodosFor,
  quoteTotal,
  rentedSupplies,
  sourceLabel,
  supplyGroups,
  type RentalQuote,
  type Supply,
} from "@/lib/event-planning";
import {
  AddLine,
  Card,
  GuestsBadge,
  HeadcountNotice,
  HostPicker,
  LIST_FILTERS,
  PeoplePicker,
  Person,
  SectionTop,
  newId,
  signupFor,
  signupGoes,
  usePlan,
  type ListFilter,
} from "./shared";

export function PlanSupplies() {
  const { plan, update, me, signupRows, askRemove, ready, go, opened, clearOpened } = usePlan();
  const [filter, setFilter] = useState<ListFilter>("all");
  const [editing, setEditing] = useState<string | null>(null);
  const allGroups = supplyGroups(plan);

  // A link from a to-do opens its supply.
  useEffect(() => {
    if (!opened || !plan.supplies.some((s) => s.id === opened)) return;
    setEditing(opened);
    clearOpened();
  }, [opened, plan.supplies, clearOpened]);

  const needsSomeone = (supply: Supply) => {
    if (supply.got || supply.source === "place") return false;
    const row = signupFor(supply, signupRows);
    return row ? row.names.length < row.needed : !supply.who;
  };
  const shown = (supply: Supply) => (filter === "mine" ? supply.who === me : filter === "open" ? needsSomeone(supply) : true);
  const got = plan.supplies.filter((s) => s.got).length;

  // The server keeps the sign-up sheet's row in step with the supply.
  const save = (next: Supply) => {
    const apply = () => {
      update((p) => ({ ...p, supplies: p.supplies.map((s) => (s.id === next.id ? next : s)) }));
      setEditing(null);
    };
    const before = plan.supplies.find((s) => s.id === next.id);
    const signup = before && signupFor(before, signupRows);
    // Taking it off the sheet emails the guests who signed up, so ask first.
    if (signup && signup.names.length > 0 && !next.askGuests) {
      askRemove({
        title: `Stop asking guests for "${next.label}"?`,
        description: signupGoes(signup, true),
        confirmLabel: "Stop asking",
        onConfirm: apply,
      });
    } else apply();
  };

  const addTodoFor = (supply: Supply) => {
    const id = newId();
    const verb = supply.source === "rent" ? "Book" : supply.source === "borrow" ? "Pick up" : "Get";
    update((p) => ({ ...p, todos: [...p.todos, { ...newTodo(`${verb} the ${supply.label.toLowerCase()}`, id), supplyIds: [supply.id] }] }));
    go("todos", id);
  };

  return (
    <section aria-label="Supplies" className="flex flex-col gap-5">
      <SectionTop title="Supplies" sub={`${got} of ${plan.supplies.length} got`}>
        <SegmentedControl label="Show" hideLabel className="w-full sm:w-80" options={LIST_FILTERS} value={filter} onChange={setFilter} />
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

      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="flex min-w-0 flex-col gap-5">
          {allGroups.map((group) => {
            const rows = plan.supplies.filter((s) => s.group === group && shown(s));
            if (filter !== "all" && rows.length === 0) return null;
            return (
              <div key={group} className="flex flex-col gap-2">
                <div className="flex min-h-8 items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-secondary">{group}</h3>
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
                <ul className="flex flex-col divide-y divide-secondary rounded-xl border border-secondary bg-primary">
                  {rows.map((supply) =>
                    editing === supply.id ? (
                      <li key={supply.id} className="p-3 sm:p-4">
                        <SupplyEditor supply={supply} onSave={save} onCancel={() => setEditing(null)} />
                      </li>
                    ) : (
                      <SupplyRow
                        key={supply.id}
                        supply={supply}
                        onGot={(next) => update((p) => ({ ...p, supplies: p.supplies.map((s) => (s.id === supply.id ? { ...s, got: next } : s)) }))}
                        onEdit={() => setEditing(supply.id)}
                        onAddTodo={() => addTodoFor(supply)}
                        onAskGuests={() => save({ ...supply, askGuests: !supply.askGuests, who: supply.askGuests ? supply.who : null })}
                        onRemove={() =>
                          askRemove({
                            title: `Remove "${supply.label}"?`,
                            description:
                              signupGoes(signupFor(supply, signupRows), supply.askGuests) || "It comes off the supplies, and off any to-do that covers it.",
                            // Rows that named it are left as they are: the plan drops a link to a supply that's gone when it's read.
                            onConfirm: () =>
                              update((p) => ({
                                ...p,
                                supplies: p.supplies.filter((s) => s.id !== supply.id),
                                // A section stays after its last supply goes, until the host removes it.
                                groups: supplyGroups(p),
                              })),
                          })
                        }
                      />
                    ),
                  )}
                  {filter === "all" && (
                    <li className="p-2">
                      <AddLine
                        placeholder={`Add to ${group}`}
                        onAdd={(label) => update((p) => ({ ...p, supplies: [...p.supplies, newSupply(group, label, newId())] }))}
                      />
                    </li>
                  )}
                </ul>
              </div>
            );
          })}

          {filter !== "all" && plan.supplies.filter(shown).length === 0 && (
            <p className="rounded-xl border border-dashed border-secondary p-6 text-center text-sm text-tertiary">
              {filter === "mine" ? "You aren't bringing anything yet." : "Everything has someone."}
            </p>
          )}

          {filter === "all" && (
            <div className="max-w-sm">
              <AddLine
                placeholder="Add a section, like Decorations"
                button="Add section"
                onAdd={(name) => update((p) => ({ ...p, groups: supplyGroups({ groups: [...supplyGroups(p), name], supplies: [] }) }))}
              />
            </div>
          )}
        </div>

        <RentalQuotes />
      </div>
    </section>
  );
}

function SupplyRow({
  supply,
  onGot,
  onEdit,
  onAddTodo,
  onAskGuests,
  onRemove,
}: {
  supply: Supply;
  onGot: (got: boolean) => void;
  onEdit: () => void;
  onAddTodo: () => void;
  onAskGuests: () => void;
  onRemove: () => void;
}) {
  const { plan, me, label, count, signupRows, go } = usePlan();
  const signup = signupFor(supply, signupRows);
  // Once it's got, what was left to do for it no longer matters here.
  const todos = supply.got ? [] : openTodosFor(supply.id, plan.todos);
  const short = supply.perGuest && supply.quantity !== null && supply.quantity < count.coming && supply.source !== "place";
  const details: ReactNode[] = [];
  const source = sourceLabel(supply.source);
  if (source) details.push(<span key="source">{source}</span>);
  if (supply.perGuest && supply.quantity !== null && supply.source !== "place") {
    details.push(
      <span key="count" className={cx(short && "font-medium text-warning-primary")}>
        {short ? `${count.coming} coming, ${count.coming - supply.quantity} short` : `${count.coming} coming`}
      </span>,
    );
  }
  if (supply.cost) {
    details.push(
      <span key="cost">
        {formatDollars(supply.cost)}
        {supply.paidBy && `, ${supply.paidBy === me ? "you" : label(supply.paidBy).split(" ")[0]} paid`}
      </span>,
    );
  } else if (supply.estimate && !supply.askGuests && (supply.source === "buy" || supply.source === "rent" || supply.source === null)) {
    details.push(<span key="cost">about {formatDollars(supply.estimate)}</span>);
  }
  if (supply.note) details.push(<span key="note">{supply.note}</span>);

  return (
    <li className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-x-3 gap-y-1.5 p-3 sm:grid-cols-[auto_minmax(0,1fr)_auto_auto]">
      <Checkbox aria-label={`Got ${supply.label}`} size="md" isSelected={supply.got} onChange={onGot} className="mt-0.5" />
      <div className="flex min-w-0 flex-col gap-1">
        <button type="button" onClick={onEdit} className="cursor-pointer text-left">
          <span className={cx("block font-medium", supply.got ? "text-tertiary" : "text-primary")}>
            {supply.label}
            {supply.quantity !== null && <span className="font-normal text-tertiary"> × {supply.quantity}</span>}
            {supply.got && <span className="ml-2 text-sm font-normal text-mint-800 dark:text-mint-300">Got</span>}
          </span>
          {details.length > 0 && (
            <span className="flex flex-wrap gap-x-1.5 text-sm text-tertiary">
              {details.map((detail, i) => (
                <span key={i} className="inline-flex gap-x-1.5">
                  {i > 0 && <span aria-hidden="true">·</span>}
                  {detail}
                </span>
              ))}
            </span>
          )}
        </button>
        {todos.map((todo) => (
          <button
            key={todo.id}
            type="button"
            onClick={() => go("todos", todo.id)}
            className="inline-flex cursor-pointer items-center gap-1.5 self-start text-left text-sm text-brand-secondary hover:underline"
          >
            <ListTodo aria-hidden="true" className="size-3.5 shrink-0" />
            <span>
              {todo.label}
              {todo.due && `, by ${formatPlanDate(todo.due)}`}
              {todo.who.length > 0 && ` · ${todo.who.map((key) => label(key).split(" ")[0]).join(", ")}`}
            </span>
          </button>
        ))}
      </div>
      <div className="col-start-2 row-start-2 justify-self-start sm:col-start-3 sm:row-start-1 sm:justify-self-end">
        {signup ? (
          <GuestsBadge row={signup} />
        ) : supply.who ? (
          <button type="button" onClick={onEdit} aria-label={`${supply.label}: ${label(supply.who)} brings it. Change`} className="cursor-pointer">
            <Person who={supply.who} />
          </button>
        ) : supply.source === "place" ? null : (
          <button
            type="button"
            onClick={onEdit}
            className="cursor-pointer rounded-full border border-dashed border-primary px-2.5 py-0.5 text-sm text-tertiary hover:text-primary"
          >
            No one yet
          </button>
        )}
      </div>
      <div className="col-start-3 row-start-1 sm:col-start-4">
        <RowActionsMenu
          label={`More actions for ${supply.label}`}
          actions={[
            { id: "edit", label: "Edit", icon: Pencil },
            { id: "todo", label: "Add a to-do for this", icon: ListTodo },
            { id: "guests", label: supply.askGuests ? "Stop asking guests" : "Ask guests to bring it", icon: Users },
            { id: "remove", label: "Remove", icon: Trash2, destructive: true },
          ]}
          onAction={(id) => (id === "edit" ? onEdit() : id === "todo" ? onAddTodo() : id === "guests" ? onAskGuests() : onRemove())}
        />
      </div>
    </li>
  );
}

function SupplyEditor({ supply, onSave, onCancel }: { supply: Supply; onSave: (supply: Supply) => void; onCancel: () => void }) {
  const [label, setLabel] = useState(supply.label);
  const [quantity, setQuantity] = useState(supply.quantity === null ? "" : String(supply.quantity));
  const [perGuest, setPerGuest] = useState(supply.perGuest);
  const [source, setSource] = useState(supply.source);
  const [who, setWho] = useState(supply.who ? [supply.who] : []);
  const [cost, setCost] = useState(supply.cost === null ? "" : String(supply.cost));
  const [paidBy, setPaidBy] = useState(supply.paidBy);
  const [note, setNote] = useState(supply.note ?? "");
  const [askGuests, setAskGuests] = useState(supply.askGuests);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!label.trim()) return;
    const count = Math.round(Number(quantity));
    const amount = Number(cost.replace(/[$,]/g, ""));
    onSave({
      ...supply,
      label: label.trim(),
      quantity: quantity.trim() && Number.isFinite(count) && count > 0 ? count : null,
      perGuest: perGuest && quantity.trim() !== "",
      source,
      who: askGuests ? null : (who[0] ?? null),
      cost: cost.trim() && Number.isFinite(amount) && amount > 0 ? amount : null,
      paidBy: cost.trim() ? paidBy : null,
      note: note.trim() || null,
      askGuests,
    });
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <Input label="What" value={label} onChange={setLabel} isRequired autoFocus />
      <div className="grid gap-4 sm:grid-cols-2">
        <Input label="How many" type="number" inputMode="numeric" value={quantity} onChange={setQuantity} />
        <Input label="Cost" inputMode="decimal" placeholder={supply.estimate ? `About ${formatDollars(supply.estimate)}` : "$"} value={cost} onChange={setCost} />
      </div>
      {quantity.trim() !== "" && <Checkbox label="One for each person coming" isSelected={perGuest} onChange={setPerGuest} />}
      {cost.trim() !== "" && <HostPicker title="Who paid" value={paidBy} onChange={setPaidBy} />}
      {source === "place" ? (
        <p className="text-sm text-tertiary">Comes with the place.</p>
      ) : (
        <SegmentedControl label="Where it comes from" options={SUPPLY_SOURCES} value={source} onChange={setSource} className="sm:max-w-md" />
      )}
      <Checkbox label="Ask guests to bring it" hint="It goes on the invitation's sign-up sheet." isSelected={askGuests} onChange={setAskGuests} />
      {!askGuests && <PeoplePicker label="Who brings it" value={who} onChange={setWho} />}
      <TextArea label="Note" value={note} onChange={setNote} rows={2} />
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit">Save</Button>
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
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
        <HostPicker title="Who pays for the rentals" value={plan.quotePaidBy} onChange={(key) => update((p) => ({ ...p, quotePaidBy: key }))} />
      )}
      <AddLine
        placeholder="Add a rental company"
        onAdd={(name) => update((p) => ({ ...p, quotes: [...p.quotes, { id: newId(), name, link: null, prices: {}, delivery: null }] }))}
      />
    </Card>
  );
}
