// "Rose Chen is the same person as Aunt Rose": puts two people's gifts on one
// page of the gift history. The website's SamePersonDialog
// (src/components/gift-history/people-dialogs.tsx).

import { router, useLocalSearchParams } from "expo-router";
import { useRef, useState } from "react";

import { asPicked, entryFor, otherPeople, type GiftHistory, type PickedPerson } from "@shared/gift-history";

import { FormBody, WithHistory } from "@/components/gift-history/form-modal";
import { PeoplePicker, type PeoplePickerHandle } from "@/components/gift-history/people-picker";
import { EmptyState, haptic, Text } from "@/components/ui";
import { errorMessage } from "@/lib/data";
import { useGiftAction } from "@/lib/gift-history-data";

export default function SamePersonScreen() {
  const { entry: key } = useLocalSearchParams<{ entry: string }>();
  // Read once: when the two are together, this person is gone from the history.
  const [person, setPerson] = useState<PickedPerson | null>(null);
  return (
    <WithHistory title="Same person">
      {(history) => {
        const entry = entryFor(history, key);
        const who = person ?? (entry?.people.length === 1 ? asPicked(entry.people[0]) : null);
        return who ? (
          <SamePersonForm person={who} history={history} onStart={() => setPerson(who)} />
        ) : (
          <EmptyState icon="gift" title="This page is gone" />
        );
      }}
    </WithHistory>
  );
}

const pick = ({ id, publicId, name }: PickedPerson) => ({ id, publicId, name });

function SamePersonForm({ person, history, onStart }: { person: PickedPerson; history: GiftHistory; onStart: () => void }) {
  const { run, isPending } = useGiftAction();
  const picker = useRef<PeoplePickerHandle>(null);
  const [picked, setPicked] = useState<PickedPerson[]>([]);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    const [into] = picker.current?.finish() ?? picked;
    if (!into) return setError("Pick who it is.");
    setError(null);
    onStart();
    try {
      const { entryKey } = await run<{ entryKey: string }>("mergeHistoryPeople", [pick(person), pick(into)]);
      haptic("success");
      router.dismissTo({ pathname: "/gifts/[entry]", params: { entry: entryKey } });
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  return (
    <FormBody error={error} save={{ title: "Put together", loading: isPending, onPress: save }}>
      <Text variant="title" accessibilityRole="header">
        {`Who is ${person.name}?`}
      </Text>
      <Text variant="subhead" tone="secondary">
        Their gifts move to that person&apos;s page. You can&apos;t undo this.
      </Text>
      <PeoplePicker
        ref={picker}
        value={picked}
        onChange={(people) => {
          setPicked(people);
          setError(null);
        }}
        known={otherPeople(history, person)}
        label="The same person as"
        max={1}
      />
    </FormBody>
  );
}
