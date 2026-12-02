// "Gift profile": your birthday, sizes and likes, for people picking gifts.
// The website's Account page card (src/components/account-settings.tsx).

import { Stack } from "expo-router";

import { GiftProfileForm } from "@/components/gift-profile-form";
import { KeyboardScrollView } from "@/components/keyboard";
import { ErrorState, LoadingState } from "@/components/ui";
import { errorMessage } from "@/lib/data";
import { useAccountPage, useRunPeopleAction } from "@/lib/people-data";
import { spacing, useTheme } from "@/lib/theme";
import { pageContent } from "@/lib/layout";

export default function GiftProfileScreen() {
  const theme = useTheme();
  const page = useAccountPage();
  const { run } = useRunPeopleAction();
  const data = page.data;
  if (!data) {
    return page.isError ? <ErrorState message={errorMessage(page.error)} onRetry={() => page.refetch()} /> : <LoadingState />;
  }
  return (
    <>
      <Stack.Screen options={{ title: "Gift profile" }} />
      <KeyboardScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        style={{ backgroundColor: theme.background }}
        contentContainerStyle={pageContent({ padding: spacing.lg, gap: spacing.lg, paddingBottom: 120 })}
      >
        <GiftProfileForm initial={data.giftProfile} onSave={(profile) => run("giftProfile.saveGiftProfile", profile)} />
      </KeyboardScrollView>
    </>
  );
}
