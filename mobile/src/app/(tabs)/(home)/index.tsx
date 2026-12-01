import { router, Stack } from "expo-router";
import { RefreshControl, ScrollView, View } from "react-native";

import { featuredEvent, HOME_LISTS_SHOWN } from "@shared/home-feed";

import { AccountButton } from "@/components/home/account-button";
import { ComingUp } from "@/components/home/coming-up";
import { FeaturedEvent } from "@/components/home/featured-event";
import { FollowingUpdates } from "@/components/home/following-updates";
import { HomeSection } from "@/components/home/home-section";
import { ListCoverCard } from "@/components/home/list-cover-card";
import { ListUpdates } from "@/components/home/list-updates";
import { NeedsYou } from "@/components/home/needs-you";
import { PlayUpdateNotice } from "@/components/play-update-notice";
import { Button, EmptyState, ErrorState, IconButton, LoadingState } from "@/components/ui";
import { UpdateFailedNotice, updatingHeader, useUpdateStatus } from "@/components/update-status";
import { errorMessage, homeLists, useDashboard } from "@/lib/data";
import { Grid, pageContent, useWideWindow, WIDE_PAGE_WIDTH } from "@/lib/layout";
import { usePullToRefresh } from "@/lib/pull-to-refresh";
import { spacing, useTheme } from "@/lib/theme";

// Home, the first tab. It shows the website's Home
// (src/components/dashboard-home.tsx), from the same loader
// (src/lib/dashboard-page.ts), as sections in order of urgency, each only
// when it has something:
//
// 1. An event today or tomorrow, in a large card.
// 2. Needs you: follow requests, details to review, the profile prompt.
// 3. Coming up: the next events.
// 4. On your lists: gifts, items, suggestions and RSVPs lately.
// 5. From people you follow: items they added, and birthdays.
// 6. Your lists: the first few. The Gift lists tab has them all.
//
// Older servers send none of the new sections, so those show nothing. On a
// wide screen, Coming up sits in a column at the right of the updates.
export default function HomeScreen() {
  const theme = useTheme();
  const dashboard = useDashboard();
  const pull = usePullToRefresh(dashboard.refetch);
  const update = useUpdateStatus(dashboard, pull.refreshing);
  const data = dashboard.data;
  const wide = useWideWindow();

  const lists = data ? homeLists(data) : [];
  const featured = data ? featuredEvent(data.upcomingEvents ?? [], data.today) : null;
  // Times like "5 minutes ago" count from when Home last loaded, so they
  // match the data they're about.
  const now = new Date(dashboard.dataUpdatedAt);

  const header = (
    <Stack.Screen
      options={{
        // "Updating…" while a saved copy reloads (src/components/update-status.tsx).
        ...updatingHeader(update, theme.textSecondary, { largeTitle: true }),
        headerRight: () => (
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
            <IconButton icon="add" accessibilityLabel="Start something new" onPress={() => router.push("/new")} />
            <AccountButton followRequests={data?.followRequestCount ?? 0} />
          </View>
        ),
      }}
    />
  );

  if (!data) {
    return (
      <>
        {header}
        <ScrollView
          contentInsetAdjustmentBehavior="automatic"
          style={{ backgroundColor: theme.background }}
          contentContainerStyle={{ flexGrow: 1 }}
          refreshControl={<RefreshControl {...pull} tintColor={theme.tint} />}
        >
          {dashboard.isPending ? (
            <LoadingState />
          ) : (
            <ErrorState message={errorMessage(dashboard.error)} onRetry={() => dashboard.refetch()} />
          )}
        </ScrollView>
      </>
    );
  }

  const comingUp = (
    <ComingUp events={(data.upcomingEvents ?? []).filter((event) => event.id !== featured?.event.id)} today={data.today} />
  );
  const updates = (
    <>
      <NeedsYou data={data} />
      <ListUpdates updates={data.updates ?? []} now={now} />
      <FollowingUpdates updates={data.followingUpdates ?? []} birthdays={data.birthdays ?? []} today={data.today} now={now} />
    </>
  );
  // The side column only when both columns have something in them.
  const hasUpdates =
    data.followRequestCount > 0 ||
    (data.detailReviews?.length ?? 0) > 0 ||
    data.showProfilePrompt ||
    (data.updates?.length ?? 0) > 0 ||
    (data.followingUpdates?.length ?? 0) > 0 ||
    (data.birthdays?.length ?? 0) > 0;
  const hasComingUp = (data.upcomingEvents ?? []).some((event) => event.id !== featured?.event.id);

  return (
    <>
      {header}
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: theme.background }}
        contentContainerStyle={pageContent({ padding: spacing.lg, paddingTop: spacing.xs, gap: spacing.xl, flexGrow: 1 }, WIDE_PAGE_WIDTH)}
        refreshControl={<RefreshControl {...pull} tintColor={theme.tint} />}
      >
        {/* A newer build on Google Play. Android only. */}
        <PlayUpdateNotice />

        {update === "failed" ? <UpdateFailedNotice onRetry={() => dashboard.refetch()} /> : null}

        {featured ? <FeaturedEvent event={featured.event} when={featured.when} /> : null}

        {wide && hasUpdates && hasComingUp ? (
          <View style={{ flexDirection: "row", alignItems: "flex-start", gap: spacing.xxl }}>
            <View style={{ flex: 1, minWidth: 0, gap: spacing.xl }}>{updates}</View>
            <View style={{ width: SIDE_COLUMN }}>{comingUp}</View>
          </View>
        ) : (
          <>
            {/* On a phone, Needs you comes before Coming up, then the rest of the updates. */}
            <NeedsYou data={data} />
            {comingUp}
            <ListUpdates updates={data.updates ?? []} now={now} />
            <FollowingUpdates updates={data.followingUpdates ?? []} birthdays={data.birthdays ?? []} today={data.today} now={now} />
          </>
        )}

        {lists.length > 0 ? (
          <HomeSection title="Your lists">
            <Grid minColumnWidth={300} pageWidth={WIDE_PAGE_WIDTH}>
              {lists.slice(0, HOME_LISTS_SHOWN).map((registry) => (
                <ListCoverCard
                  key={registry.id}
                  registry={registry}
                  today={data.today}
                  onPress={() => router.push({ pathname: "/registry/[id]", params: { id: registry.id } })}
                />
              ))}
            </Grid>
            {lists.length > HOME_LISTS_SHOWN ? (
              <Button
                title={`See all ${lists.length} lists`}
                variant="ghost"
                size="medium"
                onPress={() => router.navigate("/lists")}
              />
            ) : null}
          </HomeSection>
        ) : (
          <EmptyState
            icon="gift"
            title="No gift lists yet"
            action={
              <View style={{ width: "100%", maxWidth: 320 }}>
                <Button title="Start something new" icon="add" onPress={() => router.push("/new")} />
              </View>
            }
          />
        )}
      </ScrollView>
    </>
  );
}

/** The width of Coming up at the right of the updates on a wide screen. */
const SIDE_COLUMN = 340;
