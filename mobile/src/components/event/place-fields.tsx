import { useEffect, useRef } from "react";
import { View } from "react-native";

import { usePlaceSuggestions } from "@/components/place-suggestions";
import { Field } from "@/components/ui";
import { spacing } from "@/lib/theme";

/** An event's place as the form keeps it. */
export interface PlaceValue {
  name: string;
  address: string;
  /** Google's id, when the place was picked from the suggestions. */
  placeId: string | null;
}

type FieldName = "name" | "address";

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
  const valueRef = useRef(value);
  useEffect(() => {
    valueRef.current = value;
  });

  const { search, blur, list, open } = usePlaceSuggestions<FieldName>((pick) => {
    const now = valueRef.current;
    onChange(
      addressOnly
        ? { ...now, address: pick.address, placeId: null }
        : { name: pick.name ?? now.name, address: pick.address, placeId: pick.placeId },
    );
  });

  const type = (field: FieldName, text: string) => {
    // Typed by hand, so whatever Google id the place had no longer fits it.
    onChange({ ...valueRef.current, [field]: text, placeId: null });
    search(field, text);
  };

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
