// Says when a screen is showing the copy saved on the phone while it reloads.
//
// The app opens a screen straight from what it saved last time (src/lib/query.tsx)
// and reloads it in the background. That copy can be days old, so while the
// reload runs the header says "Updating…", and if it fails the screen says so
// instead of quietly keeping the old copy.

import { ActivityIndicator, Platform, StyleSheet, View } from "react-native";

import { Notice } from "@/components/notice";
import { Text } from "@/components/ui";

/** How old the shown copy must be before a reload says "Updating…". */
const OLD_COPY_MS = 60_000;

export type UpdateStatus = "updating" | "failed" | null;

type Reloadable = {
  isFetching: boolean;
  isFetchedAfterMount: boolean;
  isRefetchError: boolean;
  dataUpdatedAt: number;
};

/**
 * "updating" while a reload runs over a copy the person hasn't seen refreshed
 * yet: the one saved on the phone, or one over a minute old, such as when the
 * app comes back to the front. A quick reload after a change they made stays
 * quiet. "failed" when the last reload failed and the old copy is still shown.
 */
export function useUpdateStatus(query: Reloadable, pulling = false): UpdateStatus {
  if (query.isFetching) {
    if (pulling) return null; // The pull's own spinner shows.
    const old = !query.isFetchedAfterMount || Date.now() - query.dataUpdatedAt > OLD_COPY_MS;
    return old ? "updating" : null;
  }
  return query.isRefetchError ? "failed" : null;
}

/**
 * Header options that show "Updating…" while `status` is "updating", for a
 * screen's `<Stack.Screen options>`. It takes the title's place, which the
 * person already knows from what they tapped. A tab's large title on iPhone
 * hides that place, so there it goes at the left of the header, which tabs
 * leave empty.
 *
 * Header options are merged with earlier ones, so this always names the
 * option, to clear it once the reload is done.
 */
export function updatingHeader(status: UpdateStatus, color: string, { largeTitle = false } = {}) {
  const shown = status === "updating" ? () => <UpdatingTitle color={color} /> : undefined;
  return largeTitle && Platform.OS === "ios" ? { headerLeft: shown } : { headerTitle: shown };
}

/** A small spinner and "Updating…". */
export function UpdatingTitle({ color }: { color: string }) {
  return (
    <View style={styles.row} accessible accessibilityRole="progressbar" accessibilityLabel="Updating">
      <ActivityIndicator size="small" color={color} />
      <Text variant="footnote" style={{ color, fontWeight: "600" }}>
        Updating…
      </Text>
    </View>
  );
}

/** Shown when the reload failed and the screen still shows the saved copy. */
export function UpdateFailedNotice({ title = "Couldn't update this page", onRetry }: { title?: string; onRetry: () => void }) {
  return (
    <Notice
      icon="error"
      tone="danger"
      title={title}
      message="This is what the phone saved last time."
      action={{ title: "Try again", onPress: onRetry }}
    />
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 4 },
});
