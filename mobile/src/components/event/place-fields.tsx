import { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { newPlaceSession, placeQuery, PLACE_SEARCH_DELAY_MS, type PlaceSuggestion } from "@shared/place-search";
import { Icon } from "@/components/icon";
import { Field, haptic, Text } from "@/components/ui";
import { pickPlace, suggestPlaces } from "@/lib/events-data";
import { radius, spacing, useTheme } from "@/lib/theme";

/** An event's place as the form keeps it. */
export interface PlaceValue {
  name: string;
  address: string;
  /** Google's id, when the place was picked from the suggestions. */
  placeId: string | null;
}

type FieldName = "name" | "address";

// Once the website says it has no Google key, no field asks again until the app restarts.
let placesOff = false;

/**
 * The event form's Place and Address fields, with suggestions from Google
 * under the field as the host types, like the website's form
 * (src/components/place-fields.tsx). Picking a business fills in both and
 * keeps Google's id for the maps link. Picking an address fills in the
 * Address only. Typing in either field by hand drops the id.
 *
 * With `addressOnly`, it shows only the Address, as for a meal train's
 * drop-off address. Picks there never keep an id.
 */
export function PlaceFields({
  value,
  onChange,
  addressOnly = false,
  addressLabel = "Address",
  addressHint,
  namePlaceholder,
}: {
  value: PlaceValue;
  onChange: (next: PlaceValue) => void;
  addressOnly?: boolean;
  addressLabel?: string;
  addressHint?: string;
  namePlaceholder?: string;
}) {
  const theme = useTheme();
  const [open, setOpen] = useState<FieldName | null>(null);
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([]);
  const session = useRef<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Answers that arrive after a newer search, or after a pick, are dropped.
  const latest = useRef(0);
  const valueRef = useRef(value);
  const openRef = useRef(open);
  useEffect(() => {
    valueRef.current = value;
    openRef.current = open;
  });

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const close = () => {
    latest.current++;
    if (timer.current) clearTimeout(timer.current);
    setOpen(null);
    setSuggestions([]);
  };

  // Leaving the field closes its list, a moment later so a tap on a
  // suggestion that blurs the field still lands.
  const blur = (field: FieldName) =>
    setTimeout(() => {
      if (openRef.current === field) close();
    }, 250);

  const search = (field: FieldName, text: string) => {
    if (timer.current) clearTimeout(timer.current);
    const query = placesOff ? null : placeQuery(text);
    if (!query) {
      close();
      return;
    }
    const request = ++latest.current;
    timer.current = setTimeout(async () => {
      session.current ??= newPlaceSession();
      try {
        const result = await suggestPlaces(query, session.current);
        if (request !== latest.current) return;
        if (result.off) {
          placesOff = true;
          close();
          return;
        }
        setSuggestions(result.suggestions);
        setOpen(result.suggestions.length > 0 ? field : null);
      } catch {
        if (request === latest.current) close();
      }
    }, PLACE_SEARCH_DELAY_MS);
  };

  const type = (field: FieldName, text: string) => {
    // Typed by hand, so whatever Google id the place had no longer fits it.
    onChange({ ...valueRef.current, [field]: text, placeId: null });
    search(field, text);
  };

  const choose = async (suggestion: PlaceSuggestion) => {
    haptic();
    const token = session.current;
    session.current = null;
    close();
    if (!token) return;
    const request = latest.current;
    try {
      const pick = await pickPlace(suggestion, token);
      if (request !== latest.current || !pick) return;
      const now = valueRef.current;
      onChange(
        addressOnly
          ? { ...now, address: pick.address, placeId: null }
          : { name: pick.name ?? now.name, address: pick.address, placeId: pick.placeId },
      );
    } catch {
      // Google didn't answer. The fields keep what the host typed.
    }
  };

  const list = (field: FieldName) =>
    open === field ? (
      <View
        accessibilityLabel="Suggested places"
        style={[styles.list, { backgroundColor: theme.surface, borderColor: theme.border }]}
      >
        {suggestions.map((suggestion, index) => (
          <Pressable
            key={suggestion.placeId}
            accessibilityRole="button"
            accessibilityLabel={suggestion.detail ? `${suggestion.name}, ${suggestion.detail}` : suggestion.name}
            onPress={() => void choose(suggestion)}
            style={({ pressed }) => [
              styles.row,
              index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border },
              pressed && { backgroundColor: theme.surfaceAlt },
            ]}
          >
            <Icon name={suggestion.isBusiness ? "store" : "location"} size={18} color={theme.textTertiary} />
            <View style={{ flex: 1 }}>
              <Text numberOfLines={1} style={{ fontWeight: "600" }}>
                {suggestion.name}
              </Text>
              {suggestion.detail ? (
                <Text variant="footnote" tone="tertiary" numberOfLines={1}>
                  {suggestion.detail}
                </Text>
              ) : null}
            </View>
          </Pressable>
        ))}
        {/* Google's terms ask for its attribution next to its suggestions. */}
        <Text variant="footnote" tone="tertiary" style={[styles.attribution, { borderTopColor: theme.border }]}>
          Google Maps
        </Text>
      </View>
    ) : null;

  return (
    <>
      {!addressOnly && (
        <View style={{ gap: spacing.xs }}>
          <Field
            label="Place"
            value={value.name}
            onChangeText={(text) => type("name", text)}
            onBlur={() => blur("name")}
            maxLength={120}
            placeholder={namePlaceholder}
            autoComplete="off"
          />
          {list("name")}
        </View>
      )}
      <View style={{ gap: spacing.xs }}>
        <Field
          label={addressLabel}
          value={value.address}
          onChangeText={(text) => type("address", text)}
          onBlur={() => blur("address")}
          maxLength={300}
          multiline
          placeholder={"123 Main St\nSan Francisco, CA 94102"}
          hint={open === "address" ? undefined : addressHint}
          textContentType="fullStreetAddress"
        />
        {list("address")}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  list: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.md,
    overflow: "hidden",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    minHeight: 48,
  },
  attribution: {
    textAlign: "right",
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
