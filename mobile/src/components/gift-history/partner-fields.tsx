// Says who the viewer gives and gets gifts with. It's about every gift, so it
// saves by itself, also inside the gift form.

import { useRef, useState } from "react";
import { View } from "react-native";

import type { knownPeople, PickedPerson } from "@shared/gift-history";

import { PeoplePicker, type PeoplePickerHandle } from "@/components/gift-history/people-picker";
import { Button, haptic, Text } from "@/components/ui";
import { errorMessage } from "@/lib/data";
import { useGiftAction } from "@/lib/gift-history-data";
import { spacing } from "@/lib/theme";

export function PartnerFields({
  known,
  autoFocus,
  onSaved,
}: {
  known: ReturnType<typeof knownPeople>;
  autoFocus?: boolean;
  onSaved: (person: PickedPerson) => void;
}) {
  const { run, isPending } = useGiftAction();
  const picker = useRef<PeoplePickerHandle>(null);
  const [picked, setPicked] = useState<PickedPerson[]>([]);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    const [person] = picker.current?.finish() ?? picked;
    if (!person) return setError("Add their name.");
    setError(null);
    try {
      await run("setGiftPartner", [{ id: person.id, publicId: person.publicId, name: person.name }]);
      haptic("success");
      onSaved(person);
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  return (
    <View style={{ gap: spacing.md }}>
      <Text variant="subhead" tone="secondary">
        Do you give gifts with a partner? Add them, and gifts can be from you both. They aren&apos;t told.
      </Text>
      <PeoplePicker ref={picker} value={picked} onChange={setPicked} known={known} label="Your partner" max={1} autoFocus={autoFocus} />
      {error ? (
        <Text variant="footnote" tone="danger" accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
      <Button title="Add partner" size="medium" variant="secondary" loading={isPending} onPress={save} />
    </View>
  );
}
