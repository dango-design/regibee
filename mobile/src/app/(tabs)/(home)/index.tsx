import { router, Stack } from "expo-router";
import { RefreshControl, ScrollView, View } from "react-native";

import { comingUpEvents, featuredEvent, HOME_LISTS_SHOWN } from "@shared/home-feed";

import { AccountButton } from "@/components/home/account-button";
import { ComingUp } from "@/components/home/coming-up";
import { FeaturedEvent } from "@/components/home/featured-event";
import { FollowingUpdates } from "@/components/home/following-updates";
import { HomeSection } from "@/components/home/home-section";
import { ListCoverCard } from "@/components/home/list-cover-card";
import { ListUpdates } from "@/components/home/list-updates";
import { NeedsYou } from "@/components/home/needs-you";
import { OtaUpdateNotice } from "@/components/ota-update-notice";
import { PlayUpdateNotice } from "@/components/play-update-notice";
import { Button, EmptyState, ErrorState, IconButton, LoadingState } from "@/components/ui";
import { UpdateFailedNotice, updatingHeader, useUpdateStatus } from "@/components/update-status";
import { PhotoAskLine } from "@/components/photo-ask-line";
import { errorMessage, homeLists, useDashboard } from "@/lib/data";
import { Grid, pageContent, useWideWindow, WIDE_PAGE_WIDTH } from "@/lib/layout";
import { usePullToRefresh } from "@/lib/pull-to-refresh";
import { spacing, useTheme } from "@/lib/theme";
import { useWhatsNew } from "@/lib/whats-new";

// Home, the first tab. It shows the website's Home
// (src/components/dashboard-home.tsx), from the same loader
// (src/lib/dashboard-page.ts), as sections in order of urgency, each only
// when it has something:
//
// 1. An event on now, today or tomorrow, in a large card.
// 2. Needs you: invitations to answer, follow requests, co-host invitations, details to review, the
//    profile prompt.
// 3. Coming up: the next events.
// 4. On your lists: gifts, items, suggestions and RSVPs lately.
// 5. From people you follow: items they added, and birthdays.
// 6. Your lists: the first few. The Gift lists tab has them all.
//
// On a wide screen, Coming up sits in a column at the right of the updates.
// On a busy day (4 or 5 has something) the updates can run long, so the
// lists move up: on a phone, to a row that scrolls sideways right after
// Needs you, and on a wide screen, under Coming up in the right-hand column.
// The website's Home does the same. Older servers send none of the new
// sections, so those show nothing.
export default function HomeScreen() {
  const theme = useTheme();
  const dashboard = useDashboard();
  const pull = usePullToRefresh(dashboard.refetch);
  const update = useUpdateStatus(dashboard, pull.refreshing);
  const data = dashboard.data;
  const wide = useWideWindow();
  // Opens What's new once when there are updates this account hasn't seen.
  useWhatsNew();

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

  const upcoming = comingUpEvents(data.upcomingEvents ?? [], featured?.event.id, data.rsvpRequests ?? []);
  const comingUp = <ComingUp events={upcoming} today={data.today} />;
  // Something for the left column on a wide screen.
  const hasUpdates =
    (data.rsvpRequests?.length ?? 0) > 0 ||
    data.followRequestCount > 0 ||
    (data.hostInvites?.length ?? 0) > 0 ||
    (data.addressRequests?.length ?? 0) > 0 ||
    (data.detailReviews?.length ?? 0) > 0 ||
    (data.giftCheckIns?.length ?? 0) > 0 ||
    Boolean(data.giftRoundup) ||
    data.showProfilePrompt ||
    (data.updates?.length ?? 0) > 0 ||
    (data.followingUpdates?.length ?? 0) > 0 ||
    (data.birthdays?.length ?? 0) > 0;
  // The updates can run long. Needs you and the event card can't.
  const busy =
    (data.updates?.length ?? 0) > 0 || (data.followingUpdates?.length ?? 0) > 0 || (data.birthdays?.length ?? 0) > 0;
  const hasComingUp = upcoming.length > 0;
  const shownLists = lists.slice(0, HOME_LISTS_SHOWN);
  const openList = (id: string) => router.push({ pathname: "/registry/[id]", params: { id } });

  // "row" scrolls sideways, "column" stacks the cards in the side column, and
  // "grid" fills the page's width.
  const yourLists = (layout: "row" | "column" | "grid") =>
    shownLists.length > 0 ? (
      <HomeSection
        title="Your lists"
        more={lists.length > shownLists.length ? { title: `See all ${lists.length}`, href: "/lists" } : undefined}
      >
        {layout === "row" ? (
          // It runs to the screen's edges, and each card stops at the left edge.
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            snapToInterval={ROW_CARD_WIDTH + spacing.md}
            decelerationRate="fast"
            style={{ marginHorizontal: -spacing.lg }}
            contentContainerStyle={{ paddingHorizontal: spacing.lg, gap: spacing.md }}
          >
            {shownLists.map((registry) => (
              <ListCoverCard
                key={registry.id}
                registry={registry}
                today={data.today}
                onPress={() => openList(registry.id)}
                style={{ width: ROW_CARD_WIDTH }}
              />
            ))}
          </ScrollView>
        ) : layout === "column" ? (
          <View style={{ gap: spacing.md }}>
            {shownLists.map((registry) => (
              <ListCoverCard key={registry.id} registry={registry} today={data.today} onPress={() => openList(registry.id)} />
            ))}
          </View>
        ) : (
          <Grid minColumnWidth={300} pageWidth={WIDE_PAGE_WIDTH}>
            {shownLists.map((registry) => (
              <ListCoverCard key={registry.id} registry={registry} today={data.today} onPress={() => openList(registry.id)} />
            ))}
          </Grid>
        )}
      </HomeSection>
    ) : null;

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
        {/* An over-the-air update has downloaded. Hidden while Play's shows. */}
        <OtaUpdateNotice />

        {update === "failed" ? <UpdateFailedNotice onRetry={() => dashboard.refetch()} /> : null}

        {/* After approving a follow request here. It's outside Needs you, which
            goes away with the last request. */}
        <PhotoAskLine spot="home" />

        {featured ? <FeaturedEvent event={featured.event} when={featured.when} /> : null}

        {wide && hasUpdates && (hasComingUp || (busy && shownLists.length > 0)) ? (
          <>
            {/* The updates at the left, Coming up at the right, and the lists
                under it on a busy day. */}
            <View style={{ flexDirection: "row", alignItems: "flex-start", gap: spacing.xxl }}>
              <View style={{ flex: 1, minWidth: 0, gap: spacing.xl }}>
                <NeedsYou data={data} />
                <ListUpdates updates={data.updates ?? []} now={now} />
                <FollowingUpdates updates={data.followingUpdates ?? []} birthdays={data.birthdays ?? []} today={data.today} now={now} />
              </View>
              <View style={{ width: SIDE_COLUMN, gap: spacing.xl }}>
                {comingUp}
                {busy ? yourLists("column") : null}
              </View>
            </View>
            {busy ? null : yourLists("grid")}
          </>
        ) : !wide && busy ? (
          <>
            {/* On a phone, the lists come right after Needs you, in a row, so
                a busy day doesn't push them off the screen. */}
            <NeedsYou data={data} />
            {yourLists("row")}
            {comingUp}
            <ListUpdates updates={data.updates ?? []} now={now} />
            <FollowingUpdates updates={data.followingUpdates ?? []} birthdays={data.birthdays ?? []} today={data.today} now={now} />
          </>
        ) : (
          <>
            {/* A quiet day, or a wide screen with no side column: one column. */}
            <NeedsYou data={data} />
            {comingUp}
            <ListUpdates updates={data.updates ?? []} now={now} />
            <FollowingUpdates updates={data.followingUpdates ?? []} birthdays={data.birthdays ?? []} today={data.today} now={now} />
            {yourLists("grid")}
          </>
        )}

        {lists.length === 0 ? (
          <EmptyState
            icon="gift"
            title="No gift lists yet"
            action={
              <View style={{ width: "100%", maxWidth: 320 }}>
                <Button title="Start something new" icon="add" onPress={() => router.push("/new")} />
              </View>
            }
          />
        ) : null}
      </ScrollView>
    </>
  );
}

/** The width of Coming up and the lists at the right of the updates on a wide screen. */
const SIDE_COLUMN = 340;

/** A list's card in the row on a phone. The next card peeks in at the right. */
const ROW_CARD_WIDTH = 260;
