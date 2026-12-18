import { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { newPlaceSession, placeQuery, PLACE_SEARCH_DELAY_MS, type PlacePick, type PlaceSuggestion } from "@shared/place-search";
import { Icon } from "@/components/icon";
import { haptic, Text } from "@/components/ui";
import { pickPlace, suggestPlaces } from "@/lib/events-data";
import { radius, spacing, useTheme } from "@/lib/theme";

// Once the website says it has no Google key, no field asks again until the app restarts.
let placesOff = false;

/**
 * Google's suggestions under a text field, as someone types a place or an
 * address, like the website's (src/components/place-suggestions.tsx). The
 * event form's fields (event/place-fields.tsx) and a mailing address's street
 * (address-fields.tsx) both use it.
 *
 * The form calls `search` as someone types and `blur` when they leave the
 * field, and puts `list` under it. `onPick` gets what the picked suggestion
 * fills in.
 */
export function usePlaceSuggestions<F extends string>(onPick: (pick: PlacePick) => void) {
  const theme = useTheme();
  const [open, setOpen] = useState<F | null>(null);
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([]);
  const session = useRef<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Answers that arrive after a newer search, or after a pick, are dropped.
  const latest = useRef(0);
  const onPickRef = useRef(onPick);
  const openRef = useRef(open);
  useEffect(() => {
    onPickRef.current = onPick;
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
  const blur = (field: F) =>
    setTimeout(() => {
      if (openRef.current === field) close();
    }, 250);

  const search = (field: F, text: string) => {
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
      onPickRef.current(pick);
    } catch {
      // Google didn't answer. The fields keep what was typed.
    }
  };

  const list = (field: F) =>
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

  return { search, blur, list, open };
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
