import { router, Stack } from "expo-router";
import { useState } from "react";
import { Alert, RefreshControl, View } from "react-native";
import { ScrollViewContainer } from "react-native-reorderable-list";

import { ComingUp } from "@/components/home/coming-up";
import { HomeNote } from "@/components/home/home-note";
import { HomeSection } from "@/components/home/home-section";
import { ListCoverCard } from "@/components/home/list-cover-card";
import { ListOrderRows, REORDER_HINT } from "@/components/list-order-rows";
import { PlayUpdateNotice } from "@/components/play-update-notice";
import { Button, EmptyState, ErrorState, IconButton, LoadingState, Text } from "@/components/ui";
import { errorMessage, homeLists, useDashboard, useSaveListOrder } from "@/lib/data";
import { Grid, pageContent, useWideWindow, WIDE_PAGE_WIDTH } from "@/lib/layout";
import { usePullToRefresh } from "@/lib/pull-to-refresh";
import { spacing, useTheme } from "@/lib/theme";
import type { RegistrySummary } from "@/lib/types";

// The home tab. It shows the website's My registries tab
// (src/app/(protected)/dashboard/(tabs)/(overview)/page.tsx), from the same
// loader, as a stack of sections (HomeSection): first what's waiting on the
// person, then their events, then their lists, in their own order. New kinds of updates can go
// in as more sections. On a wide screen the lists' cards sit side by side,
// with Coming up in a column at their right.
export default function HomeScreen() {
  const theme = useTheme();
  const dashboard = useDashboard();
  const pull = usePullToRefresh(dashboard.refetch);
  const data = dashboard.data;
  // Every list they own or help manage, in their order. A list someone else
  // also manages shows their faces on its card.
  const lists = data ? homeLists(data) : [];
  const hasLists = lists.length > 0;
  const [reordering, setReordering] = useState(false);
  const saveOrder = useSaveListOrder();

  // On a wide screen, what's coming up goes in a column at the right of the
  // lists. On a phone it sits above them.
  const wide = useWideWindow();

  // What's waiting on the person. These show with no lists too: someone with
  // no list can still have follow requests.
  const notes =
    data && (data.giftsThisWeek > 0 || data.followRequestCount > 0 || data.showProfilePrompt) ? (
      <View style={{ gap: spacing.md }}>
        {data.giftsThisWeek > 0 ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: spacing.xs }}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: theme.success }} />
            <Text variant="subhead" tone="secondary">
              {data.giftsThisWeek === 1 ? "1 gift reserved this week" : `${data.giftsThisWeek} gifts reserved this week`}
            </Text>
          </View>
        ) : null}
        {data.followRequestCount > 0 ? (
          <HomeNote
            icon="personAdd"
            tint="blushSoft"
            text={
              data.followRequestCount === 1
                ? "1 person wants to follow you"
                : `${data.followRequestCount} people want to follow you`
            }
            action="Review"
            onPress={() => router.push("/account/follows")}
          />
        ) : null}
        {data.showProfilePrompt ? (
          <HomeNote
            icon="link"
            tint="tealSoft"
            text="Give friends one link to all your registries"
            action="Choose"
            onPress={() => router.push("/account/profile")}
          />
        ) : null}
      </View>
    ) : null;

  const comingUp = data ? <ComingUp events={data.upcomingEvents ?? []} today={data.today} /> : null;

  const listsSection =
    data && hasLists ? (
      <HomeSection
        title="Your lists"
        action={
          lists.length > 1 || reordering
            ? { title: reordering ? "Done" : "Reorder", onPress: () => setReordering((value) => !value) }
            : undefined
        }
      >
        {reordering ? (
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
          <ListCards lists={lists} today={data.today} />
        )}
      </HomeSection>
    ) : null;

  return (
    <>
      <Stack.Screen
        options={{
          headerRight: () => (
            <IconButton icon="add" accessibilityLabel="Start something new" onPress={() => router.push("/new")} />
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
        {/* A newer build on Google Play. Android only. */}
        <PlayUpdateNotice />

        {!data ? (
          dashboard.isPending ? (
            <LoadingState />
          ) : (
            <ErrorState message={errorMessage(dashboard.error)} onRetry={() => dashboard.refetch()} />
          )
        ) : (
          <>
            {notes}
            {wide && hasLists && (data.upcomingEvents?.length ?? 0) > 0 ? (
              // A wide screen: what's coming up goes in a column at the right
              // of the lists.
              <View style={{ flexDirection: "row", alignItems: "flex-start", gap: spacing.xxl }}>
                <View style={{ flex: 1, minWidth: 0 }}>{listsSection}</View>
                <View style={{ width: SIDE_COLUMN }}>{comingUp}</View>
              </View>
            ) : (
              <>
                {comingUp}
                {listsSection}
              </>
            )}

            {!hasLists ? (
              <EmptyState
                icon="gift"
                title="No registries yet"
                action={
                  <View style={{ width: "100%", maxWidth: 320 }}>
                    <Button title="Start something new" icon="add" onPress={() => router.push("/new")} />
                  </View>
                }
              />
            ) : null}
          </>
        )}
      </ScrollViewContainer>
    </>
  );
}

/** The width of "Coming up" at the right of the lists on a wide screen. */
const SIDE_COLUMN = 340;

/** The lists' cards, in columns when there's room. */
function ListCards({ lists, today }: { lists: RegistrySummary[]; today: string }) {
  return (
    <Grid minColumnWidth={300} pageWidth={WIDE_PAGE_WIDTH}>
      {lists.map((registry) => (
        <ListCoverCard
          key={registry.id}
          registry={registry}
          today={today}
          onPress={() => router.push({ pathname: "/registry/[id]", params: { id: registry.id } })}
        />
      ))}
    </Grid>
  );
}
