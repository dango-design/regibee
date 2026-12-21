"use client";

// The places the hosts are considering, side by side, on the Planning tab.
// Each says how many it fits, what it costs and which supplies it already
// has. Picking one covers those supplies. It goes on the invitation only when a host says so,
// since guests see that, and the page then asks whether to tell them.

import { useEffect, useRef, useState } from "react";
import { Check, ExternalLink, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RowActionsMenu } from "@/components/row-actions-menu";
import { PlaceFields, type PlaceValue } from "@/components/place-fields";
import { cx } from "@/lib/utils/cx";
import { formatDollars, venueFit, type EventPlan, type VenueOption } from "@/lib/event-planning";
import { BoxField, NoteField, PersonChip, QuickAdd, dollarsFrom, wholeFrom } from "./controls";
import { SectionTop, newId, usePlan } from "./shared";
import { SuppliesChip } from "./todos";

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
  const where = picked
    ? `${picked.name} is ${isOnInvitation(picked, eventPlace) ? "on the invitation" : "picked"}.`
    : eventPlace.name
      ? `${eventPlace.name} is on the invitation. Add places here to compare them.`
      : "Add the places you're considering to compare them.";

  return (
    <section aria-label="Place" className="flex flex-col gap-5">
      <SectionTop title="Place" sub={where}>
        <p className="text-sm text-secondary">
          <span className="font-semibold text-primary">{count.coming} coming</span>
          {count.waiting > 0 && ` · ${count.waiting} haven't said yes or no`}
        </p>
      </SectionTop>

      <ul className={cx("grid gap-4 sm:grid-cols-2 xl:grid-cols-3", editing !== null && "items-start")}>
        {plan.venues.map((venue) => (
          <li key={venue.id}>
            {editing === venue.id ? (
              <OpenPlace
                venue={venue}
                onPatch={(change) =>
                  update((p) => {
                    const venues = p.venues.map((v) => (v.id === venue.id ? { ...v, ...change } : v));
                    const next = venues.find((v) => v.id === venue.id)!;
                    // What a picked place comes with may have changed, so work out its supplies again.
                    return { ...(p.pickedVenue === venue.id && change.comesWith ? withPlace(p, next) : p), venues };
                  })
                }
                onClose={() => setEditing(null)}
              />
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
        <li className="self-start rounded-2xl border border-dashed border-primary focus-within:border-solid focus-within:border-brand">
          <QuickAdd
            label="Add a place"
            hint="The community hall"
            onAdd={(name) => {
              const id = newId();
              update((p) => ({
                ...p,
                venues: [...p.venues, { id, name, address: "", link: null, fits: null, cost: null, paidBy: null, details: "", comesWith: [] }],
              }));
              setEditing(id);
            }}
          />
        </li>
      </ul>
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
        "relative flex h-full flex-col gap-3 rounded-2xl border bg-primary p-4 transition-shadow hover:shadow-md",
        picked ? "border-brand ring-1 ring-brand" : "border-secondary hover:border-primary",
      )}
    >
      {/* A click anywhere opens it to change. Its links and buttons sit above this. */}
      <button
        type="button"
        aria-label={`Edit ${venue.name}`}
        onClick={onEdit}
        className="absolute inset-0 cursor-pointer rounded-[inherit] outline-focus-ring focus-visible:outline-2 focus-visible:outline-offset-2"
      />
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="font-semibold text-primary">
            {venue.link ? (
              <a href={venue.link} target="_blank" rel="noopener noreferrer" className="relative z-1 inline-flex items-center gap-1 hover:underline">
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
          className="z-1"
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
      <div className="pointer-events-none mt-auto pt-1 *:pointer-events-none [&_button]:pointer-events-auto [&_button]:relative [&_button]:z-1">
        {picked ? (
          <div className="flex flex-col items-start gap-2">
            <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-secondary">
              <Check aria-hidden="true" className="size-4" />
              {isOnInvitation(venue, eventPlace) ? "Picked, and on the invitation" : "Picked"}
            </p>
            {!isOnInvitation(venue, eventPlace) && putPlaceOnInvitation && (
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

/** A place's details, saved as they're filled in. */
function OpenPlace({ venue, onPatch, onClose }: { venue: VenueOption; onPatch: (change: Partial<VenueOption>) => void; onClose: () => void }) {
  return (
    <div
      role="group"
      aria-label={venue.name}
      onKeyDown={(e) => e.key === "Escape" && !e.defaultPrevented && e.currentTarget.contains(e.target as Node) && onClose()}
      className="flex flex-col gap-4 rounded-2xl bg-primary p-4 shadow-lg ring-1 ring-primary"
    >
      <NameAndAddress venue={venue} onPatch={onPatch} />
      <div className="grid grid-cols-2 gap-4">
        <BoxField label="Fits about" inputMode="numeric" value={venue.fits === null ? "" : String(venue.fits)} onSave={(text) => onPatch({ fits: wholeFrom(text) })} />
        <BoxField
          label="Cost"
          inputMode="decimal"
          placeholder="$"
          value={venue.cost === null ? "" : String(venue.cost)}
          onSave={(text) => {
            const cost = dollarsFrom(text);
            onPatch({ cost, ...(cost === null && { paidBy: null }) });
          }}
        />
      </div>
      <BoxField
        label="Link"
        type="url"
        placeholder="https://"
        value={venue.link ?? ""}
        onSave={(text) => onPatch({ link: text ? (/^https?:\/\//i.test(text) ? text : `https://${text}`) : null })}
      />
      <NoteField
        label="Details"
        value={venue.details}
        onSave={(details) => onPatch({ details })}
        placeholder="Parking, bathrooms, what's allowed"
        maxLength={1000}
        className="rounded-lg px-3 py-2 text-secondary ring-1 ring-primary ring-inset focus:ring-2 focus:ring-brand"
      />
      <div className="flex flex-wrap gap-2">
        <SuppliesChip what={venue.name} value={venue.comesWith} onChange={(comesWith) => onPatch({ comesWith })} empty="Comes with" some={(count) => `Comes with ${count}`} />
        {venue.cost !== null && (
          <PersonChip action="Who pays" what={venue.name} value={venue.paidBy ? [venue.paidBy] : []} onChange={(who) => onPatch({ paidBy: who[0] ?? null })} hostsOnly />
        )}
      </div>
      <Button variant="outline" className="self-end" onClick={onClose}>
        Close
      </Button>
    </div>
  );
}

/** The name and address, with suggestions as a host types in either. Kept once they leave both fields, or pick a suggestion. */
function NameAndAddress({ venue, onPatch }: { venue: VenueOption; onPatch: (change: Partial<VenueOption>) => void }) {
  const [value, setValue] = useState<PlaceValue>({ name: venue.name, address: venue.address, placeId: null });
  const latest = useRef({ value, venue, onPatch });
  useEffect(() => {
    latest.current = { value, venue, onPatch };
  });
  const keep = (next: PlaceValue) => {
    const { venue: now, onPatch: patch } = latest.current;
    const name = next.name.trim() || now.name;
    const address = next.address.trim();
    if (name !== now.name || address !== now.address) patch({ name, address });
  };
  // Closing the card keeps what was typed.
  const keepRef = useRef(keep);
  useEffect(() => {
    keepRef.current = keep;
  });
  useEffect(() => () => keepRef.current(latest.current.value), []);
  return (
    <div className="flex flex-col gap-4" onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && keep(value)}>
      <PlaceFields
        value={value}
        onChange={(next) => {
          setValue(next);
          if (next.placeId) keep(next);
        }}
      />
    </div>
  );
}
