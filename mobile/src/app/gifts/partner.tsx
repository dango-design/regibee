// Who the viewer gives and gets gifts with. Only the viewer sees it, and the
// partner isn't told. The website's PartnerDialog
// (src/components/gift-history/people-dialogs.tsx).

import { router } from "expo-router";
import { useState } from "react";

import { knownPeople, type GiftHistory } from "@shared/gift-history";

import { FormBody, WithHistory } from "@/components/gift-history/form-modal";
import { PartnerFields } from "@/components/gift-history/partner-fields";
import { Button, Text } from "@/components/ui";
import { errorMessage } from "@/lib/data";
import { useGiftAction } from "@/lib/gift-history-data";

export default function PartnerScreen() {
  return <WithHistory title="Your partner">{(history) => <Partner history={history} />}</WithHistory>;
}

function Partner({ history }: { history: GiftHistory }) {
  const { run, isPending } = useGiftAction();
  // Read once, so the words don't change while the screen closes after a save.
  const [partner] = useState(() => history.people.find((person) => person.isPartner));
  const [error, setError] = useState<string | null>(null);

  async function clear() {
    setError(null);
    try {
      await run("setGiftPartner", [null]);
      router.back();
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  if (!partner) {
    return (
      <FormBody>
        <PartnerFields known={knownPeople(history)} autoFocus onSaved={() => router.back()} />
      </FormBody>
    );
  }
  return (
    <FormBody>
      <Text variant="body">{`Gifts can be from you and ${partner.name}, and to you both.`}</Text>
      {error ? (
        <Text variant="footnote" tone="danger" accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
      <Button title="Stop giving gifts together" variant="secondary" size="medium" loading={isPending} onPress={clear} />
    </FormBody>
  );
}
