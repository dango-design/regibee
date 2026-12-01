// The Gift lists tab: every list the person owns or helps manage, in their
// own order, with Reorder to change it. The website's Gift lists tab
// (/dashboard/lists). It reads the same data as Home (useDashboard), so
// opening it asks the server nothing extra.

import { router, Stack } from "expo-router";
import { useState } from "react";
import { Alert, Pressable, RefreshControl, View } from "react-native";
import { ScrollViewContainer } from "react-native-reorderable-list";

import { ListCoverCard } from "@/components/home/list-cover-card";
import { ListOrderRows, REORDER_HINT } from "@/components/list-order-rows";
import { Button, EmptyState, ErrorState, IconButton, LoadingState, Text } from "@/components/ui";
import { UpdateFailedNotice, updatingHeader, useUpdateStatus } from "@/components/update-status";
import { errorMessage, homeLists, useDashboard, useSaveListOrder } from "@/lib/data";
import { Grid, pageContent, WIDE_PAGE_WIDTH } from "@/lib/layout";
import { usePullToRefresh } from "@/lib/pull-to-refresh";
import { spacing, useTheme } from "@/lib/theme";

export default function GiftListsScreen() {
  const theme = useTheme();
  const dashboard = useDashboard();
  const pull = usePullToRefresh(dashboard.refetch);
  const update = useUpdateStatus(dashboard, pull.refreshing);
  const data = dashboard.data;
  const lists = data ? homeLists(data) : [];
  const [reordering, setReordering] = useState(false);
  const saveOrder = useSaveListOrder();
  // Reorder shows once there are two lists to swap. Done stays while
  // reordering, even if a list went away meanwhile.
  const canReorder = lists.length > 1 || reordering;

  return (
    <>
      <Stack.Screen
        options={{
          // "Updating…" while a saved copy reloads (src/components/update-status.tsx).
          ...updatingHeader(update, theme.textSecondary, { largeTitle: true }),
          headerRight: () => (
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
              {canReorder ? (
                <Pressable
                  accessibilityRole="button"
                  hitSlop={12}
                  onPress={() => setReordering((value) => !value)}
                  style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1, paddingHorizontal: 4 })}
                >
                  <Text variant="callout" tone="tint" style={{ fontWeight: "600" }}>
                    {reordering ? "Done" : "Reorder"}
                  </Text>
                </Pressable>
              ) : null}
              {reordering ? null : (
                <IconButton icon="add" accessibilityLabel="Start something new" onPress={() => router.push("/new")} />
              )}
            </View>
          ),
        }}
      />
      {/* Its Reorder mode drags rows inside the page (ListOrderRows), which
          needs this kind of scroll view. */}
      <ScrollViewContainer
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: theme.background }}
        contentContainerStyle={pageContent({ padding: spacing.lg, paddingTop: spacing.xs, gap: spacing.xl, flexGrow: 1 }, WIDE_PAGE_WIDTH)}
        refreshControl={<RefreshControl {...pull} tintColor={theme.tint} />}
      >
        {data && update === "failed" ? <UpdateFailedNotice onRetry={() => dashboard.refetch()} /> : null}
        {!data ? (
          dashboard.isPending ? (
            <LoadingState />
          ) : (
            <ErrorState message={errorMessage(dashboard.error)} onRetry={() => dashboard.refetch()} />
          )
        ) : lists.length === 0 ? (
          <EmptyState
            icon="gift"
            title="No gift lists yet"
            action={
              <View style={{ width: "100%", maxWidth: 320 }}>
                <Button title="Start something new" icon="add" onPress={() => router.push("/new")} />
              </View>
            }
          />
        ) : reordering ? (
          <View style={{ gap: spacing.md }}>
            <Text variant="footnote" tone="secondary">
              {REORDER_HINT}
            </Text>
            <ListOrderRows
              lists={lists}
              onMove={(ids) =>
                saveOrder.mutate(ids, {
                  onError: (error) => Alert.alert("That order didn't save", errorMessage(error)),
                })
              }
            />
          </View>
        ) : (
          <Grid minColumnWidth={300} pageWidth={WIDE_PAGE_WIDTH}>
            {lists.map((registry) => (
              <ListCoverCard
                key={registry.id}
                registry={registry}
                today={data.today}
                onPress={() => router.push({ pathname: "/registry/[id]", params: { id: registry.id } })}
              />
            ))}
          </Grid>
        )}
      </ScrollViewContainer>
    </>
  );
}
