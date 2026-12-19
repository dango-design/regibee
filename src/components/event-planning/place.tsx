"use client";

// The places the hosts are considering, on the Planning tab. Each says how
// many it fits, what it costs and which supplies it already has. Picking one
// covers those supplies. It goes on the invitation only when a host says so,
// since guests see that, and the page then asks whether to tell them.

import { useState, type FormEvent } from "react";
import { Check, ExternalLink, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RowActionsMenu } from "@/components/row-actions-menu";
import { Input } from "@/components/base/input/input";
import { TextArea } from "@/components/base/textarea/textarea";
import { cx } from "@/lib/utils/cx";
import { formatDollars, venueFit, type EventPlan, type VenueOption } from "@/lib/event-planning";
import { AddLine, HostPicker, SectionTop, SupplyPicker, newId, usePlan } from "./shared";

/** The plan with this place picked: its supplies are covered, and the last place's are needed again. */
function withPlace(plan: EventPlan, venue: VenueOption | null): EventPlan {
  const before = plan.venues.find((v) => v.id === plan.pickedVenue);
  const covered = venue?.comesWith ?? [];
  const freed = (before?.comesWith ?? []).filter((id) => !covered.includes(id));
  return {
    ...plan,
    pickedVenue: venue?.id ?? null,
    supplies: plan.supplies.map((s) =>
      covered.includes(s.id)
        ? { ...s, source: "place", got: true }
        : freed.includes(s.id) && s.source === "place"
          ? { ...s, source: "rent", got: false }
          : s,
    ),
  };
}

const oneLine = (text: string | null) => (text ?? "").replace(/\s+/g, " ").trim();

/** Whether the invitation already shows this place: its name, and its address when it has one. */
export function isOnInvitation(venue: Pick<VenueOption, "name" | "address">, place: { name: string | null; address: string | null }): boolean {
  if (oneLine(venue.name) !== oneLine(place.name)) return false;
  return venue.address === "" || oneLine(venue.address) === oneLine(place.address);
}

export function PlanPlace() {
  const { plan, update, count, askRemove, eventPlace } = usePlan();
  const [editing, setEditing] = useState<string | null>(null);
  const picked = plan.venues.find((v) => v.id === plan.pickedVenue);

  return (
    <section aria-label="Place" className="flex flex-col gap-5">
      <SectionTop
        title="Place"
        sub={picked ? (isOnInvitation(picked, eventPlace) ? `${picked.name} is on the invitation.` : `${picked.name} is picked.`) : "Not decided yet."}
      >
        <p className="text-sm text-secondary">
          <span className="font-semibold text-primary">{count.coming} coming</span>
          {count.waiting > 0 && ` · ${count.waiting} haven't said yes or no`}
        </p>
      </SectionTop>

      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {plan.venues.map((venue) => (
          <li key={venue.id}>
            {editing === venue.id ? (
              <div className="rounded-2xl border border-secondary bg-primary p-4">
                <PlaceEditor
                  venue={venue}
                  onSave={(next) => {
                    update((p) => {
                      const venues = p.venues.map((v) => (v.id === next.id ? next : v));
                      // What a picked place comes with may have changed, so work out its supplies again.
                      return { ...(p.pickedVenue === next.id ? withPlace(p, next) : p), venues };
                    });
                    setEditing(null);
                  }}
                  onCancel={() => setEditing(null)}
                />
              </div>
            ) : (
              <PlaceCard
                venue={venue}
                picked={venue.id === plan.pickedVenue}
                onPick={() => update((p) => withPlace(p, venue))}
                onEdit={() => setEditing(venue.id)}
                onRemove={() =>
                  askRemove({
                    title: `Remove "${venue.name}"?`,
                    description:
                      venue.id === plan.pickedVenue ? "It comes off the places you're considering. The invitation stays as it is." : "It comes off the places you're considering.",
                    onConfirm: () =>
                      update((p) => {
                        const next = p.pickedVenue === venue.id ? withPlace(p, null) : p;
                        return { ...next, venues: next.venues.filter((v) => v.id !== venue.id) };
                      }),
                  })
                }
              />
            )}
          </li>
        ))}
      </ul>

      <div className="max-w-sm">
        <AddLine
          placeholder="Add a place"
          onAdd={(name) => {
            const id = newId();
            update((p) => ({
              ...p,
              venues: [...p.venues, { id, name, address: "", link: null, fits: null, cost: null, paidBy: null, details: "", comesWith: [] }],
            }));
            setEditing(id);
          }}
        />
      </div>
    </section>
  );
}

function PlaceCard({
  venue,
  picked,
  onPick,
  onEdit,
  onRemove,
}: {
  venue: VenueOption;
  picked: boolean;
  onPick: () => void;
  onEdit: () => void;
  onRemove: () => void;
}) {
  const { plan, count, eventPlace, putPlaceOnInvitation } = usePlan();
  const fit = venueFit(venue.fits, count);
  const everyone = count.coming + count.waiting;
  const comesWith = plan.supplies.filter((s) => venue.comesWith.includes(s.id));
  return (
    <article
      className={cx(
        "flex h-full flex-col gap-3 rounded-2xl border bg-primary p-4",
        picked ? "border-brand ring-1 ring-brand" : "border-secondary",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="font-semibold text-primary">
            {venue.link ? (
              <a href={venue.link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 hover:underline">
                {venue.name}
                <ExternalLink aria-hidden="true" className="size-3.5 shrink-0 text-tertiary" />
              </a>
            ) : (
              venue.name
            )}
          </h3>
          {venue.address && <p className="text-sm text-tertiary">{venue.address}</p>}
          <p className="text-sm text-secondary">
            {venue.cost ? formatDollars(venue.cost) : "Free"}
            {venue.fits !== null && ` · Fits about ${venue.fits}`}
          </p>
        </div>
        <RowActionsMenu
          label={`More actions for ${venue.name}`}
          actions={[
            { id: "edit", label: "Edit", icon: Pencil },
            { id: "remove", label: "Remove", icon: Trash2, destructive: true },
          ]}
          onAction={(id) => (id === "edit" ? onEdit() : onRemove())}
        />
      </div>
      {fit && (
        <p
          className={cx(
            "self-start rounded-full px-2.5 py-0.5 text-sm font-medium",
            fit === "roomy" && "bg-mint-50 text-mint-800 dark:bg-mint-500/10 dark:text-mint-300",
            fit === "tight" && "bg-sunshine-50 text-gray-900 dark:bg-sunshine-400/10 dark:text-sunshine-200",
            fit === "small" && "bg-error-primary text-error-primary",
          )}
        >
          {fit === "roomy" ? "Room for everyone" : fit === "tight" ? `Tight if all ${everyone} come` : `Too small for ${count.coming}`}
        </p>
      )}
      {venue.details && <p className="text-sm whitespace-pre-line text-secondary">{venue.details}</p>}
      {comesWith.length > 0 && <p className="text-sm text-tertiary">Comes with {comesWith.map((s) => s.label.toLowerCase()).join(", ")}</p>}
      <div className="mt-auto pt-1">
        {picked ? (
          <div className="flex flex-col items-start gap-2">
            <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-secondary">
              <Check aria-hidden="true" className="size-4" />
              {isOnInvitation(venue, eventPlace) ? "Picked, and on the invitation" : "Picked"}
            </p>
            {!isOnInvitation(venue, eventPlace) && (
              <>
                <p className="text-sm text-tertiary">
                  {eventPlace.name ? `The invitation says ${eventPlace.name}.` : "The invitation has no place yet."}
                </p>
                <Button variant="outline" onClick={() => putPlaceOnInvitation(venue)}>
                  Put it on the invitation
                </Button>
              </>
            )}
          </div>
        ) : (
          <Button variant="outline" onClick={onPick}>
            Pick this place
          </Button>
        )}
      </div>
    </article>
  );
}

function PlaceEditor({ venue, onSave, onCancel }: { venue: VenueOption; onSave: (venue: VenueOption) => void; onCancel: () => void }) {
  const [name, setName] = useState(venue.name);
  const [address, setAddress] = useState(venue.address);
  const [link, setLink] = useState(venue.link ?? "");
  const [fits, setFits] = useState(venue.fits === null ? "" : String(venue.fits));
  const [cost, setCost] = useState(venue.cost === null ? "" : String(venue.cost));
  const [paidBy, setPaidBy] = useState(venue.paidBy);
  const [details, setDetails] = useState(venue.details);
  const [comesWith, setComesWith] = useState(venue.comesWith);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const people = Math.round(Number(fits));
    const amount = Number(cost.replace(/[$,]/g, ""));
    onSave({
      ...venue,
      name: name.trim(),
      address: address.trim(),
      link: link.trim() || null,
      fits: fits.trim() && Number.isFinite(people) && people > 0 ? people : null,
      cost: cost.trim() && Number.isFinite(amount) && amount > 0 ? amount : null,
      paidBy: cost.trim() ? paidBy : null,
      details: details.trim(),
      comesWith,
    });
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <Input label="Name" value={name} onChange={setName} isRequired autoFocus />
      <Input label="Address" value={address} onChange={setAddress} />
      <Input label="Link" type="url" placeholder="https://" value={link} onChange={setLink} />
      <div className="grid grid-cols-2 gap-4">
        <Input label="Fits about" type="number" inputMode="numeric" value={fits} onChange={setFits} />
        <Input label="Cost" inputMode="decimal" placeholder="$" value={cost} onChange={setCost} />
      </div>
      {cost.trim() !== "" && <HostPicker title="Who pays" value={paidBy} onChange={setPaidBy} />}
      <TextArea label="Details" value={details} onChange={setDetails} rows={3} />
      <SupplyPicker label="Comes with" value={comesWith} onChange={setComesWith} />
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit">Save</Button>
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
