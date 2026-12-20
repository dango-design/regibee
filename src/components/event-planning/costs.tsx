"use client";

// The costs on the Planning tab: the place, the rentals, each supply
// with a cost and anything else, with who paid and what each host owes.
// Regibee only adds them up.

import { useRef, useState, type FormEvent } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RowActionsMenu } from "@/components/row-actions-menu";
import { Input } from "@/components/base/input/input";
import { cx } from "@/lib/utils/cx";
import { costLines, formatDollars, likelyTotal, splitCosts, type CostLine, type EventPlan, type PersonKey } from "@/lib/event-planning";
import { iconFor, type PlanIcon } from "@/lib/plan-icons";
import { PersonChip, dollarsFrom } from "./controls";
import { IconTile, supplyIcon } from "./icons";
import { EmptyList, LIST, Row } from "./rows";
import { Card, SectionTop, TEXT_BUTTON, chipClass, newId, usePlan, type PlanSection } from "./shared";

const FROM: Record<CostLine["from"], { label: string; section: PlanSection | null }> = {
  place: { label: "Place", section: "place" },
  rental: { label: "Rentals", section: "supplies" },
  supply: { label: "Supplies", section: "supplies" },
  other: { label: "Other", section: null },
};

/** A guess, to the nearest ten dollars. */
export const roughly = (amount: number) => Math.round(amount / 10) * 10;

/** The id of the row a cost line comes from, after the "supply-" or "place-" costLines puts first. */
const rowId = (line: CostLine) => line.id.slice(line.id.indexOf("-") + 1);

/** The plan with who paid for a line, wherever that's kept. */
function paidFor(plan: EventPlan, line: CostLine, paidBy: PersonKey | null): EventPlan {
  const id = rowId(line);
  const set = <T extends { id: string }>(rows: T[]) => rows.map((row) => (row.id === id ? { ...row, paidBy } : row));
  if (line.from === "supply") return { ...plan, supplies: set(plan.supplies) };
  if (line.from === "place") return { ...plan, venues: set(plan.venues) };
  if (line.from === "other") return { ...plan, otherCosts: set(plan.otherCosts) };
  return { ...plan, quotePaidBy: paidBy };
}

export function PlanCosts() {
  const { plan, update, hosts, label, go, askRemove } = usePlan();
  // Every host splits the costs until someone picks who does.
  const splitters = plan.splitBetween ?? hosts;
  // Someone who split or paid and no longer hosts stays a choice.
  const choices = [...new Set([...hosts, ...splitters])];
  const lines = costLines(plan);
  const { total, each, shares } = splitCosts(lines, splitters);
  const likely = likelyTotal(plan);
  const iconOf = (line: CostLine): PlanIcon => {
    if (line.from === "place") return { name: "pin", tone: "place" };
    if (line.from === "rental") return { name: "tent", tone: "place" };
    const supply = line.from === "supply" ? plan.supplies.find((s) => s.id === rowId(line)) : undefined;
    return supply ? supplyIcon(supply) : (iconFor(line.label) ?? { name: "wallet", tone: "day" });
  };

  return (
    <section aria-label="Costs" className="flex flex-col gap-5">
      <SectionTop
        title="Costs"
        sub={
          total > 0 ? (
            <>
              <span className="text-2xl font-semibold text-primary">{formatDollars(total)}</span> so far
              {likely > total && ` · about ${formatDollars(roughly(likely))} in all`}
            </>
          ) : (
            likely > 0 && `About ${formatDollars(roughly(likely))} in all. It's a rough guess until you add what things cost.`
          )
        }
      />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-3">
          {lines.length === 0 && <EmptyList text="No costs yet. A supply's or a place's cost shows here too." />}
          <ul aria-label="What things cost" className={LIST}>
            {lines.map((line) => {
              const from = FROM[line.from];
              return (
                <Row key={line.id} className="items-center hover:bg-transparent">
                  <IconTile icon={iconOf(line)} />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-primary">{line.label}</p>
                    {from.section && (
                      <button
                        type="button"
                        onClick={() => go(from.section!, line.from === "supply" ? rowId(line) : undefined)}
                        className={cx(TEXT_BUTTON, "font-normal text-tertiary max-sm:min-h-0 max-sm:py-1")}
                      >
                        {from.label}
                      </button>
                    )}
                  </div>
                  {(hosts.length > 1 || line.paidBy) && (
                    <PersonChip
                      action="Who paid"
                      empty="Who paid?"
                      what={line.label}
                      value={line.paidBy ? [line.paidBy] : []}
                      onChange={(who) => update((p) => paidFor(p, line, who[0] ?? null))}
                      hostsOnly
                    />
                  )}
                  <span className="min-w-14 shrink-0 text-right font-semibold text-primary tabular-nums">{formatDollars(line.amount)}</span>
                  {line.from === "other" ? (
                    <RowActionsMenu
                      label={`More actions for ${line.label}`}
                      actions={[{ id: "remove", label: "Remove", icon: Trash2, destructive: true }]}
                      onAction={() =>
                        askRemove({
                          title: `Remove "${line.label}"?`,
                          description: "It comes off the costs.",
                          onConfirm: () => update((p) => ({ ...p, otherCosts: p.otherCosts.filter((c) => c.id !== rowId(line)) })),
                        })
                      }
                    />
                  ) : (
                    lines.some((other) => other.from === "other") && <span className="size-8 shrink-0" />
                  )}
                </Row>
              );
            })}
            <li>
              <OtherCostForm />
            </li>
          </ul>
        </div>

        {(hosts.length > 1 || choices.length > 1) && (
          <Card title="Who owes what">
            <div role="group" aria-label="Split between" className="flex flex-wrap items-center gap-2">
              <span className="text-sm text-tertiary">Split between</span>
              {choices.map((key) => {
                const on = splitters.includes(key);
                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={on}
                    onClick={() =>
                      update((p) => {
                        const now = p.splitBetween ?? hosts;
                        return { ...p, splitBetween: on ? now.filter((k) => k !== key) : [...now, key] };
                      })
                    }
                    className={chipClass(on)}
                  >
                    {label(key)}
                  </button>
                );
              })}
            </div>
            {total > 0 && splitters.length > 0 && <p className="text-sm text-secondary">{formatDollars(each)} each</p>}
            <ul className="flex flex-col divide-y divide-secondary">
              {shares.map((share) => (
                <li key={share.name} className="flex items-baseline justify-between gap-3 py-2 text-sm">
                  <span className="min-w-0 truncate text-primary">{label(share.name)}</span>
                  <span className="shrink-0 text-right text-tertiary">
                    paid {formatDollars(share.paid)}
                    {Math.abs(share.balance) >= 0.005 && (
                      <span className={cx("ml-2 font-medium", share.balance > 0 ? "text-mint-800 dark:text-mint-300" : "text-primary")}>
                        {share.balance > 0 ? "gets back" : "owes"} {formatDollars(Math.abs(share.balance))}
                      </span>
                    )}
                  </span>
                </li>
              ))}
            </ul>
            <p className="text-xs text-tertiary">Regibee only adds these up. Pay each other your own way.</p>
          </Card>
        )}
      </div>
    </section>
  );
}

/** A cost that belongs to no supply or place, like a deposit. Enter adds it and goes back to the name. */
function OtherCostForm() {
  const { update } = usePlan();
  const [label, setLabel] = useState("");
  const [amount, setAmount] = useState("");
  const name = useRef<HTMLInputElement>(null);
  const value = dollarsFrom(amount);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!label.trim() || value === null) return;
    update((p) => ({ ...p, otherCosts: [...p.otherCosts, { id: newId(), label: label.trim(), amount: value, paidBy: null }] }));
    setLabel("");
    setAmount("");
    name.current?.focus();
  };
  return (
    <form onSubmit={submit} className="flex items-center gap-2 p-3">
      <Input ref={name} aria-label="Another cost" placeholder="Another cost" value={label} onChange={setLabel} maxLength={100} className="flex-1" />
      <Input aria-label="Amount" inputMode="decimal" placeholder="$" value={amount} onChange={setAmount} className="w-22" />
      <Button type="submit" variant="outline" disabled={!label.trim() || value === null}>
        Add
      </Button>
    </form>
  );
}
