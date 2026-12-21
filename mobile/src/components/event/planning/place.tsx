// The places the hosts are considering, on the app's Planning tab. It opens
// from the Summary. Each place says how many it fits, what it costs and which
// supplies it already has. Picking one covers those supplies (withPlace). It
// goes on the invitation only when a host taps "Put it on the invitation",
// since guests see that, and the app then asks whether to tell them. The
// website's is in src/components/event-planning/place.tsx.

import { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import * as WebBrowser from "expo-web-browser";

import { formatDollars, isOnInvitation, venueFit, withPlace, type VenueOption } from "@shared/event-planning";

import { PlaceFields, type PlaceValue } from "@/components/event/place-fields";
import { HeaderMenu } from "@/components/header-menu";
import { Icon } from "@/components/icon";
import { Button, Field, haptic, Text } from "@/components/ui";
import { radius, spacing, useTheme } from "@/lib/theme";

import { dollarsFrom, NumberField, PersonPicker, PlanChip, QuickAdd, wholeFrom } from "./controls";
import { newId, usePlan } from "./plan-context";
import { supplyIcon } from "./plan-icons";
import { PickSheet } from "./supplies";

export function PlanPlace() {
  const { plan, update, count, askRemove, eventPlace } = usePlan();
  const [editing, setEditing] = useState<string | null>(null);
  const picked = plan.venues.find((v) => v.id === plan.pickedVenue);
  const where = picked
    ? `${picked.name} is ${isOnInvitation(picked, eventPlace) ? "on the invitation" : "picked"}.`
    : eventPlace.name
      ? `${eventPlace.name} is on the invitation. Add places here to compare them.`
      : "Add the places you're considering to compare them.";

  const patch = (venue: VenueOption, change: Partial<VenueOption>) =>
    update((p) => {
      const venues = p.venues.map((v) => (v.id === venue.id ? { ...v, ...change } : v));
      const next = venues.find((v) => v.id === venue.id)!;
      // What a picked place comes with may have changed, so work out its supplies again.
      return { ...(p.pickedVenue === venue.id && change.comesWith ? withPlace(p, next) : p), venues };
    });
  const remove = (venue: VenueOption) =>
    askRemove({
      title: `Remove "${venue.name}"?`,
      description:
        venue.id === plan.pickedVenue ? "It comes off the places you're considering. The invitation stays as it is." : "It comes off the places you're considering.",
      onConfirm: () =>
        update((p) => {
          const next = p.pickedVenue === venue.id ? withPlace(p, null) : p;
          return { ...next, venues: next.venues.filter((v) => v.id !== venue.id) };
        }),
    });

  return (
    <View style={{ gap: spacing.lg }}>
      <View style={{ gap: 4 }}>
        <Text variant="title" accessibilityRole="header">
          Place
        </Text>
        <Text variant="subhead" tone="secondary">
          {where}
        </Text>
        <Text variant="footnote" tone="tertiary">
          {count.coming} coming{count.waiting > 0 ? ` · ${count.waiting} haven't said yes or no` : ""}
        </Text>
      </View>

      {plan.venues.map((venue) =>
        editing === venue.id ? (
          <OpenPlace key={venue.id} venue={venue} onPatch={(change) => patch(venue, change)} onClose={() => setEditing(null)} onRemove={() => remove(venue)} />
        ) : (
          <PlaceCard
            key={venue.id}
            venue={venue}
            picked={venue.id === plan.pickedVenue}
            onPick={() => update((p) => withPlace(p, venue))}
            onEdit={() => setEditing(venue.id)}
            onRemove={() => remove(venue)}
          />
        ),
      )}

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
    </View>
  );
}

function PlaceCard({ venue, picked, onPick, onEdit, onRemove }: { venue: VenueOption; picked: boolean; onPick: () => void; onEdit: () => void; onRemove: () => void }) {
  const theme = useTheme();
  const { plan, count, eventPlace, putPlaceOnInvitation, canEdit } = usePlan();
  const [putting, setPutting] = useState(false);
  const fit = venueFit(venue.fits, count);
  const everyone = count.coming + count.waiting;
  const comesWith = plan.supplies.filter((s) => venue.comesWith.includes(s.id));
  const onInvitation = isOnInvitation(venue, eventPlace);
  const fitColors =
    fit === "roomy" ? { backgroundColor: theme.successSoft, color: theme.success } : fit === "tight" ? { backgroundColor: theme.accentSoft, color: theme.onAccentSoft } : { backgroundColor: theme.dangerSoft, color: theme.danger };
  const edit = () => {
    haptic();
    onEdit();
  };
  return (
    // A tap anywhere on the card opens it to change. Its buttons are apart, so a screen reader reaches each.
    <View style={[styles.card, { backgroundColor: theme.surface, borderColor: picked ? theme.tint : theme.border, borderWidth: picked ? 2 : 1 }]}>
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: spacing.sm }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Edit ${venue.name}`}
          disabled={!canEdit}
          onPress={edit}
          style={({ pressed }) => ({ flex: 1, gap: 2, opacity: pressed ? 0.7 : 1 })}
        >
          <Text variant="headline">{venue.name}</Text>
          {venue.address ? (
            <Text variant="footnote" tone="tertiary">
              {venue.address}
            </Text>
          ) : null}
          <Text variant="subhead" tone="secondary">
            {venue.cost ? formatDollars(venue.cost) : "Free"}
            {venue.fits !== null ? ` · Fits about ${venue.fits}` : ""}
          </Text>
        </Pressable>
        {venue.link ? (
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={`Open ${venue.name}'s link`}
            hitSlop={8}
            onPress={() => void WebBrowser.openBrowserAsync(venue.link!).catch(() => {})}
            style={{ padding: 4 }}
          >
            <Icon name="external" size={16} color={theme.textTertiary} />
          </Pressable>
        ) : null}
        {canEdit ? (
          <HeaderMenu
            accessibilityLabel={`More actions for ${venue.name}`}
            title={venue.name}
            size="small"
            color={theme.textSecondary}
            choices={[
              { label: "Edit", icon: "edit", onPress: onEdit },
              { label: "Remove", icon: "trash", destructive: true, onPress: onRemove },
            ]}
          />
        ) : null}
      </View>
      {fit || venue.details || comesWith.length > 0 ? (
        <Pressable accessible={false} disabled={!canEdit} onPress={edit} style={{ gap: spacing.sm }}>
          {fit ? (
            <View style={[styles.fit, { backgroundColor: fitColors.backgroundColor }]}>
              <Text variant="footnote" style={{ color: fitColors.color, fontWeight: "600" }}>
                {fit === "roomy" ? "Room for everyone" : fit === "tight" ? `Tight if all ${everyone} come` : `Too small for ${count.coming}`}
              </Text>
            </View>
          ) : null}
          {venue.details ? (
            <Text variant="subhead" tone="secondary">
              {venue.details}
            </Text>
          ) : null}
          {comesWith.length > 0 ? (
            <Text variant="footnote" tone="tertiary">
              Comes with {comesWith.map((s) => s.label.toLowerCase()).join(", ")}
            </Text>
          ) : null}
        </Pressable>
      ) : null}
      {picked ? (
        <View style={{ gap: spacing.sm, alignItems: "flex-start" }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Icon name="check" size={15} color={theme.tint} weight="bold" />
            <Text variant="subhead" tone="tint" style={{ fontWeight: "600" }}>
              {onInvitation ? "Picked, and on the invitation" : "Picked"}
            </Text>
          </View>
          {!onInvitation && putPlaceOnInvitation ? (
            <>
              <Text variant="footnote" tone="tertiary">
                {eventPlace.name ? `The invitation says ${eventPlace.name}.` : "The invitation has no place yet."}
              </Text>
              {putPlaceOnInvitation ? (
                <Button
                  title={putting ? "Saving…" : "Put it on the invitation"}
                  variant="secondary"
                  size="small"
                  disabled={putting}
                  onPress={async () => {
                    setPutting(true);
                    await putPlaceOnInvitation(venue);
                    setPutting(false);
                  }}
                />
              ) : null}
            </>
          ) : null}
        </View>
      ) : canEdit ? (
        <Button title="Pick this place" variant="secondary" size="small" style={{ alignSelf: "flex-start" }} onPress={onPick} />
      ) : null}
    </View>
  );
}

/** A place's details, saved as they're filled in. */
function OpenPlace({ venue, onPatch, onClose, onRemove }: { venue: VenueOption; onPatch: (change: Partial<VenueOption>) => void; onClose: () => void; onRemove: () => void }) {
  const theme = useTheme();
  const { plan } = usePlan();
  const [picking, setPicking] = useState(false);
  const [link, setLink] = useState<string | null>(null);
  const keepLink = () => {
    if (link === null) return;
    const text = link.trim();
    setLink(null);
    const next = text ? (/^https?:\/\//i.test(text) ? text : `https://${text}`) : null;
    if (next !== venue.link) onPatch({ link: next });
  };
  return (
    <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border, borderWidth: 1 }]}>
      <NameAndAddress venue={venue} onPatch={onPatch} />
      <View style={{ flexDirection: "row", gap: spacing.md }}>
        <View style={{ flex: 1, gap: 4 }}>
          <Text variant="footnote" tone="secondary" style={{ fontWeight: "600" }}>
            Fits about
          </Text>
          <NumberField label={`${venue.name}: fits about`} value={venue.fits} read={wholeFrom} onSave={(fits) => onPatch({ fits })} />
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <Text variant="footnote" tone="secondary" style={{ fontWeight: "600" }}>
            Cost
          </Text>
          <NumberField
            label={`${venue.name}: cost`}
            value={venue.cost}
            read={dollarsFrom}
            prefix="$"
            onSave={(cost) => onPatch({ cost, ...(cost === null && { paidBy: null }) })}
          />
        </View>
      </View>
      <Field
        label="Link"
        value={link ?? venue.link ?? ""}
        onChangeText={setLink}
        onBlur={keepLink}
        onSubmitEditing={keepLink}
        placeholder="https://"
        keyboardType="url"
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="done"
        maxLength={500}
      />
      <DetailsField value={venue.details} onSave={(details) => onPatch({ details })} />
      <View style={styles.chips}>
        <PlanChip
          label={venue.comesWith.length > 0 ? `Comes with ${venue.comesWith.length}` : "Comes with"}
          icon="truck"
          on={venue.comesWith.length > 0}
          accessibilityLabel={`${venue.name}: the supplies it comes with`}
          onPress={() => setPicking(true)}
        />
        {venue.cost !== null ? (
          <PersonPicker action="Who pays" what={venue.name} value={venue.paidBy ? [venue.paidBy] : []} onChange={(who) => onPatch({ paidBy: who[0] ?? null })} hostsOnly />
        ) : null}
      </View>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <HeaderMenu
          accessibilityLabel={`More actions for ${venue.name}`}
          title={venue.name}
          size="small"
          color={theme.textSecondary}
          choices={[{ label: "Remove", icon: "trash", destructive: true, onPress: onRemove }]}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Close ${venue.name}`}
          hitSlop={12}
          onPress={() => {
            haptic();
            onClose();
          }}
        >
          <Text variant="callout" tone="tint" style={{ fontWeight: "600" }}>
            Close
          </Text>
        </Pressable>
      </View>
      <PickSheet
        visible={picking}
        onClose={() => setPicking(false)}
        title="Comes with"
        find="Find a supply"
        items={plan.supplies.map((s) => ({ id: s.id, label: s.label, icon: supplyIcon(s) }))}
        value={venue.comesWith}
        onChange={(comesWith) => onPatch({ comesWith })}
      />
    </View>
  );
}

function DetailsField({ value, onSave }: { value: string; onSave: (details: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const keep = () => {
    if (draft === null) return;
    const text = draft.trim();
    setDraft(null);
    if (text !== value) onSave(text);
  };
  return (
    <Field
      label="Details"
      value={draft ?? value}
      onChangeText={setDraft}
      onBlur={keep}
      placeholder="Parking, bathrooms, what's allowed"
      multiline
      maxLength={1000}
    />
  );
}

/** The name and address, with suggestions as a host types. Kept when they pick a suggestion, or close the place. */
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
  const keepRef = useRef(keep);
  useEffect(() => {
    keepRef.current = keep;
  });
  // Closing the place keeps what was typed.
  useEffect(() => () => keepRef.current(latest.current.value), []);
  return (
    <PlaceFields
      value={value}
      onChange={(next) => {
        setValue(next);
        if (next.placeId) keep(next);
      }}
    />
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.xl, padding: spacing.lg, gap: spacing.md },
  fit: { alignSelf: "flex-start", borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 3 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
});
