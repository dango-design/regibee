// When a list last synced with Elfster, and a button to stop, as on the
// website's list page (src/components/elfster-sync.tsx). The Chrome extension
// does the syncing, so the app only shows it. It never says what's been
// bought on Elfster: the list's owner mustn't see that.

import { Alert, StyleSheet, View } from "react-native";

import { elfsterSyncLine, STOP_ELFSTER_SYNC } from "@shared/elfster-sync-words";
import { timeAgo } from "@shared/home-feed";

import { Icon } from "@/components/icon";
import { Button, haptic, Text } from "@/components/ui";
import { errorMessage, useStopElfsterSync } from "@/lib/data";
import { radius, spacing, useTheme } from "@/lib/theme";

export function ElfsterSyncRow({
  registryId,
  sync,
}: {
  registryId: string;
  sync: { wishlists: number; syncedAt: string };
}) {
  const theme = useTheme();
  const stop = useStopElfsterSync(registryId);

  const ask = () =>
    Alert.alert(STOP_ELFSTER_SYNC.title, STOP_ELFSTER_SYNC.description, [
      { text: STOP_ELFSTER_SYNC.cancel, style: "cancel" },
      {
        text: STOP_ELFSTER_SYNC.confirm,
        style: "destructive",
        onPress: () =>
          stop.mutate(undefined, {
            onSuccess: () => haptic("success"),
            onError: (e) => Alert.alert("Couldn't stop syncing", errorMessage(e)),
          }),
      },
    ]);

  return (
    <View style={[styles.row, { backgroundColor: theme.surfaceAlt }]}>
      <Icon name="refresh" size={16} color={theme.textTertiary} />
      <Text variant="footnote" tone="secondary" style={{ flex: 1 }}>
        {elfsterSyncLine(sync.wishlists, timeAgo(sync.syncedAt, new Date()))}
      </Text>
      <Button title={STOP_ELFSTER_SYNC.button} size="small" variant="ghost" onPress={ask} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingLeft: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.lg,
  },
});
