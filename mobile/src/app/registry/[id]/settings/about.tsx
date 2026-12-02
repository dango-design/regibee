// About a child, on a list kept for them: their own gift profile, which
// anyone who opens the list sees. The form has its own Save.

import { parseGiftProfile } from "@shared/gift-profile";

import { GiftProfileForm } from "@/components/gift-profile-form";
import { ListSettingsScreen } from "@/components/list-settings";
import { Text } from "@/components/ui";
import { useSaveListGiftProfile } from "@/lib/settings-data";
import type { RegistryDetail } from "@/lib/types";

export default function AboutChildScreen() {
  return (
    <ListSettingsScreen title={(detail) => `About ${detail.registry.honoree_names?.trim() || "your child"}`}>
      {(detail) => <About detail={detail} />}
    </ListSettingsScreen>
  );
}

function About({ detail }: { detail: RegistryDetail }) {
  const save = useSaveListGiftProfile(detail.registry.id);
  const settings = (detail.registry.settings ?? {}) as Record<string, unknown>;
  return (
    <>
      <Text variant="footnote" tone="secondary">
        Anyone with this list&apos;s link sees these.
      </Text>
      <GiftProfileForm
        initial={parseGiftProfile(settings.gift_profile)}
        child={{ name: detail.registry.honoree_names }}
        onSave={(profile) => save.mutateAsync(profile)}
      />
    </>
  );
}
