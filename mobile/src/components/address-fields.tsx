// A mailing address: name, street, apartment, city, state and ZIP, a field
// each, like the website's (src/components/address-fields.tsx). Typing a
// street suggests addresses from Google, and picking one fills in the street,
// city, state and ZIP. Signed out there are no suggestions, and the phone's
// own autofill still works.
//
// The value is the address as text with line breaks, as it's saved
// (src/lib/address-parts.ts on the website).

import { useEffect, useRef, useState } from "react";
import { View, type TextInputProps } from "react-native";

import {
  ADDRESS_PART_LABELS,
  ADDRESS_PART_LIMITS,
  joinAddress,
  splitAddress,
  withPickedAddress,
  type AddressParts,
} from "@shared/address-parts";
import { usePlaceSuggestions } from "@/components/place-suggestions";
import { Field, Text } from "@/components/ui";
import { spacing } from "@/lib/theme";

const AUTOFILL: Record<keyof AddressParts, Pick<TextInputProps, "autoComplete" | "textContentType" | "autoCapitalize">> = {
  name: { autoComplete: "name", textContentType: "name", autoCapitalize: "words" },
  street: { autoComplete: "address-line1", textContentType: "streetAddressLine1", autoCapitalize: "words" },
  unit: { autoComplete: "address-line2", textContentType: "streetAddressLine2", autoCapitalize: "words" },
  city: { autoComplete: "postal-address-locality", textContentType: "addressCity", autoCapitalize: "words" },
  state: { autoComplete: "postal-address-region", textContentType: "addressState", autoCapitalize: "characters" },
  zip: { autoComplete: "postal-code", textContentType: "postalCode", autoCapitalize: "characters" },
};

export function AddressFields({
  label,
  value,
  onChange,
  hint,
}: {
  /** What the address is for, when nothing above the fields says it. */
  label?: string;
  value: string;
  onChange: (address: string) => void;
  hint?: string;
}) {
  // The fields keep what's typed as it is. Splitting the joined text again on
  // every key would move a city into the street while the street is empty.
  const [parts, setParts] = useState(() => splitAddress(value));
  const [shown, setShown] = useState(value);
  if (value !== shown) {
    // Changed from outside, such as by a save that tidied it.
    setShown(value);
    setParts(splitAddress(value));
  }

  // Autofill can fill several fields before the next render, so each change
  // builds on the latest fields and not the rendered ones.
  const latest = useRef(parts);
  useEffect(() => {
    latest.current = parts;
  }, [parts]);

  const update = (next: AddressParts) => {
    const text = joinAddress(next);
    latest.current = next;
    setParts(next);
    setShown(text);
    onChange(text);
  };

  const { search, blur, list } = usePlaceSuggestions<"street">((pick) =>
    update(withPickedAddress(latest.current, pick.address)),
  );

  const change = (part: keyof AddressParts, text: string) => update({ ...latest.current, [part]: text });

  const field = (part: keyof AddressParts) => ({
    label: ADDRESS_PART_LABELS[part],
    accessibilityLabel: ADDRESS_PART_LABELS[part],
    value: parts[part],
    maxLength: ADDRESS_PART_LIMITS[part],
    ...AUTOFILL[part],
  });

  return (
    <View style={{ gap: spacing.md }}>
      {label ? <Text style={{ fontWeight: "600" }}>{label}</Text> : null}
      <Field {...field("name")} onChangeText={(text) => change("name", text)} />
      <View style={{ gap: spacing.xs }}>
        <Field
          {...field("street")}
          onChangeText={(text) => {
            change("street", text);
            search("street", text);
          }}
          onBlur={() => blur("street")}
          autoCorrect={false}
        />
        {list("street")}
      </View>
      <Field {...field("unit")} onChangeText={(text) => change("unit", text)} />
      <Field {...field("city")} onChangeText={(text) => change("city", text)} />
      <View style={{ flexDirection: "row", gap: spacing.md }}>
        <View style={{ flex: 1 }}>
          <Field {...field("state")} onChangeText={(text) => change("state", text)} />
        </View>
        <View style={{ flex: 1 }}>
          <Field {...field("zip")} onChangeText={(text) => change("zip", text)} />
        </View>
      </View>
      {hint ? (
        <Text variant="footnote" tone="tertiary">
          {hint}
        </Text>
      ) : null}
    </View>
  );
}
