"use client";

// The costs on the Planning tab: the place, the rentals, each supply
// with a cost and anything else, with who paid and what each host owes.
// Regibee only adds them up.

import { useState, type FormEvent } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RowActionsMenu } from "@/components/row-actions-menu";
import { Input } from "@/components/base/input/input";
import { cx } from "@/lib/utils/cx";
import { costLines, formatDollars, likelyTotal, splitCosts, type CostLine } from "@/lib/event-planning";
import { Card, SectionTop, chipClass, newId, usePlan, type PlanSection } from "./shared";

const FROM: Record<CostLine["from"], { label: string; section: PlanSection | null }> = {
  place: { label: "Place", section: "place" },
  rental: { label: "Rentals", section: "supplies" },
  supply: { label: "Supplies", section: "supplies" },
  other: { label: "Other", section: null },
};

/** A guess, to the nearest ten dollars. */
export const roughly = (amount: number) => Math.round(amount / 10) * 10;

export function PlanCosts() {
  const { plan, update, hosts, label, go, askRemove } = usePlan();
  // Every host splits the costs until someone picks who does.
  const splitters = plan.splitBetween ?? hosts;
  // Someone who split or paid and no longer hosts stays a choice.
  const choices = [...new Set([...hosts, ...splitters])];
  const lines = costLines(plan);
  const { total, each, shares } = splitCosts(lines, splitters);
  const likely = likelyTotal(plan);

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
          ) : likely > 0 ? (
            `About ${formatDollars(roughly(likely))} in all. It's a rough guess until you add what things cost.`
          ) : (
            "Nothing yet."
          )
        }
      />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-3">
          <ul className="flex flex-col divide-y divide-secondary rounded-xl border border-secondary bg-primary">
            {lines.map((line) => {
              const from = FROM[line.from];
              return (
                <li key={line.id} className="flex items-center gap-3 p-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-primary">{line.label}</p>
                    <p className="text-sm text-tertiary">
                      {from.section ? (
                        <button type="button" onClick={() => go(from.section!)} className="cursor-pointer hover:underline">
                          {from.label}
                        </button>
                      ) : (
                        from.label
                      )}
                      {" · "}
                      {line.paidBy ? `${label(line.paidBy)} paid` : "Not paid yet"}
                    </p>
                  </div>
                  <span className="shrink-0 font-semibold text-primary tabular-nums">{formatDollars(line.amount)}</span>
                  {line.from === "other" ? (
                    <RowActionsMenu
                      label={`More actions for ${line.label}`}
                      actions={[{ id: "remove", label: "Remove", icon: Trash2, destructive: true }]}
                      onAction={() =>
                        askRemove({
                          title: `Remove "${line.label}"?`,
                          description: "It comes off the costs.",
                          onConfirm: () => update((p) => ({ ...p, otherCosts: p.otherCosts.filter((c) => `other-${c.id}` !== line.id) })),
                        })
                      }
                    />
                  ) : (
                    <span className="size-8" />
                  )}
                </li>
              );
            })}
            {lines.length === 0 && <li className="p-6 text-center text-sm text-tertiary">Add a cost to a supply, a place or below.</li>}
          </ul>
          <OtherCostForm />
        </div>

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
      </div>
    </section>
  );
}

/** A cost that belongs to no supply or place, like a deposit. */
function OtherCostForm() {
  const { update, hosts, label: nameOf } = usePlan();
  const [label, setLabel] = useState("");
  const [amount, setAmount] = useState("");
  const [paidBy, setPaidBy] = useState<string | null>(null);
  const value = Number(amount.replace(/[$,]/g, ""));
  const ready = label.trim() !== "" && Number.isFinite(value) && value > 0;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    update((p) => ({ ...p, otherCosts: [...p.otherCosts, { id: newId(), label: label.trim(), amount: value, paidBy }] }));
    setLabel("");
    setAmount("");
    setPaidBy(null);
  };
  return (
    <form onSubmit={submit} className="flex flex-col gap-3 rounded-xl border border-secondary bg-primary p-3">
      <div className="grid grid-cols-[minmax(0,1fr)_7rem] gap-3">
        <Input label="Another cost" placeholder="A deposit, a permit" value={label} onChange={setLabel} />
        <Input label="Amount" inputMode="decimal" placeholder="$" value={amount} onChange={setAmount} />
      </div>
      {ready && (
        <div role="group" aria-label="Who paid" className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-tertiary">Who paid</span>
          {hosts.map((name) => (
            <button
              key={name}
              type="button"
              aria-pressed={paidBy === name}
              onClick={() => setPaidBy(paidBy === name ? null : name)}
              className={chipClass(paidBy === name)}
            >
              {nameOf(name)}
            </button>
          ))}
        </div>
      )}
      <Button type="submit" variant="outline" disabled={!ready} className="self-start">
        Add cost
      </Button>
    </form>
  );
}
