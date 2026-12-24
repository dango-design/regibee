// The Friends tab (route "following"), in the website's two views
// (src/components/gift-history/friends-views.tsx). Gifts is the gift history
// (src/components/gift-history/gifts-view.tsx). The demo has no gift history,
// so it shows only the first view.
//
// What's new has the people you follow in a row at the top, then what's new
// with them (src/components/following-feed.tsx on the website), from the same loader
// (src/lib/people-page.ts). The feed's rules are in src/lib/friends-feed.ts.
// With nothing new, everyone's lists show straight away in place of the feed.
// Other people's lists and profiles open as guests see them.

import { Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Alert, Platform, RefreshControl, ScrollView, Share, View, type StyleProp, type ViewStyle } from "react-native";

import { looksLikeEmail } from "@shared/email-address";
import {
  FEED_FILTER_LABELS,
  feedBirthdays,
  feedFilters,
  friendFaces,
  hasNewItems,
  readFeedFilter,
  type FeedFilter,
} from "@shared/friends-feed";
import { birthdayCountdown, formatBirthdayDate, sortBirthdays } from "@shared/gift-profile";
import type { FollowingTabData } from "@shared/people-page-types";
import { profilePath, displayName } from "@shared/profile-link";
import { isPastEvent, LISTED_FOR_LABELS, listedLook, sortListedRegistries, type ListedRegistry } from "@shared/registry-listing";
import { listKindLabel } from "@shared/occasions";
import { offerPhotoAsk } from "@shared/photo-ask";

import { PreviewEmailToggle } from "@/components/event/email-preview";
import { FriendFaces } from "@/components/friends/faces";
import { BirthdayPost, FriendsPostCard } from "@/components/friends/posts";
import { ComingUpTogether } from "@/components/friends/together";
import { GiftsView } from "@/components/gift-history/gifts-view";
import { HomeSection } from "@/components/home/home-section";
import { FollowRequestCard } from "@/components/home/needs-you";
import { KeyboardScrollView } from "@/components/keyboard";
import { ListSwatch } from "@/components/list-swatch";
import { NavRow } from "@/components/nav-row";
import { ProfileAvatar } from "@/components/profile-avatar";
import { SegmentedControl, type SegmentOption } from "@/components/segmented-control";
import { Button, Card, Chip, CHIP_ROW, Divider, EmptyState, ErrorState, Field, haptic, LoadingState, Pill, Section, Text } from "@/components/ui";
import { UpdateFailedNotice, updatingHeader, useUpdateStatus } from "@/components/update-status";
import { Icon } from "@/components/icon";
import { useSession } from "@/lib/auth";
import { errorMessage } from "@/lib/data";
import { searchPeople, useFollowingTab, useRunPeopleAction, type SearchResult } from "@/lib/people-data";
import { usePullToRefresh } from "@/lib/pull-to-refresh";
import { SITE_URL } from "@/lib/supabase";
import { spacing, useTheme } from "@/lib/theme";
import { openSite } from "@/lib/web";
import { OpenLinkCard } from "@/components/open-link-card";
import { PhotoAskLine } from "@/components/photo-ask-line";
import { Grid, pageContent } from "@/lib/layout";

const MIN_NAME_LENGTH = 3;

const open = (path: string) => openSite(path);

type FriendsView = "new" | "gifts";

const VIEWS: SegmentOption<FriendsView>[] = [
  { value: "new", label: "What's new" },
  { value: "gifts", label: "Gifts" },
];

export default function FollowingScreen() {
  const { demo } = useSession();
  // A link to the gift history opens Gifts ("/following?view=gifts"), with the
  // time of the tap in `at`, so it opens again after someone switched views.
  const { view: asked, at } = useLocalSearchParams<{ view?: string; at?: string }>();
  const [view, setView] = useState<FriendsView>(asked === "gifts" ? "gifts" : "new");
  const visit = `${asked ?? ""}:${at ?? ""}`;
  const [openedVisit, setOpenedVisit] = useState(visit);
  if (visit !== openedVisit) {
    setOpenedVisit(visit);
    if (asked === "gifts") setView("gifts");
  }
  const views = demo ? null : <SegmentedControl role="tab" accessibilityLabel="Friends" options={VIEWS} value={view} onChange={setView} />;
  return view === "gifts" && !demo ? <GiftsView header={views} /> : <NewsView header={views} />;
}

function NewsView({ header }: { header: ReactNode }) {
  const theme = useTheme();
  const tab = useFollowingTab();
  const pull = usePullToRefresh(tab.refetch);
  const update = useUpdateStatus(tab, pull.refreshing);
  const [finding, setFinding] = useState(false);
  const [picked, setPicked] = useState<FeedFilter>("all");

  const data = tab.data;
  const followsNobody = data?.people.length === 0;

  const shareProfile = (path: string) => {
    const url = `${SITE_URL}${path}`;
    Share.share(Platform.OS === "ios" ? { url } : { message: url }).catch(() => {});
  };

  return (
    <KeyboardScrollView
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      style={{ backgroundColor: theme.background }}
      contentContainerStyle={pageContent({ padding: spacing.lg, gap: spacing.xl, paddingBottom: 120 })}
      refreshControl={
        <RefreshControl
          {...pull}
          tintColor={theme.tint}
        />
      }
    >
      {/* Gifts puts buttons in the header. Options are merged, so this takes them out again. */}
      <Stack.Screen options={{ ...updatingHeader(update, theme.textSecondary, { largeTitle: true }), headerRight: undefined }} />
      {header}
      {!data ? (
        tab.isError ? (
          <ErrorState message={errorMessage(tab.error)} onRetry={() => tab.refetch()} />
        ) : (
          <LoadingState />
        )
      ) : (
        <>
          {update === "failed" ? <UpdateFailedNotice onRetry={() => tab.refetch()} /> : null}
          {followsNobody ? null : (
            <FriendFaces
              faces={friendFaces({
                people: data.people,
                posts: data.posts ?? [],
                birthdays: data.birthdays,
                today: data.today,
                now: new Date(),
              })}
              finding={finding}
              onFind={() => setFinding(!finding)}
            />
          )}
          {finding || followsNobody ? (
            <>
              <PeopleSearch autoFocus={finding} />
              {data.profilePath ? (
                <Button
                  title="Share your profile"
                  icon="share"
                  size="medium"
                  variant="secondary"
                  onPress={() => shareProfile(data.profilePath!)}
                />
              ) : null}
              <OpenLinkCard />
            </>
          ) : null}
          {/* After approving a follow request here. It's outside the section,
              which goes away with the last request. */}
          <PhotoAskLine spot="friends" />
          {data.followRequests && data.followRequests.length > 0 ? (
            <HomeSection
              title="Want to follow you"
              more={
                (data.followRequestCount ?? 0) > data.followRequests.length
                  ? { title: "See all", href: "/account/follows" }
                  : undefined
              }
            >
              <View style={{ gap: spacing.md }}>
                {data.followRequests.map((request) => (
                  <FollowRequestCard key={request.publicId} request={request} photoAskSpot="friends" />
                ))}
              </View>
            </HomeSection>
          ) : null}
          <ComingUpTogether events={data.eventsTogether ?? []} />
          <WhatsNew data={data} picked={picked} onPick={setPicked} />
        </>
      )}
    </KeyboardScrollView>
  );
}

/** The filters and what they show: birthdays and posts, or everyone's lists. */
function WhatsNew({
  data,
  picked,
  onPick,
}: {
  data: FollowingTabData;
  picked: FeedFilter;
  onPick: (filter: FeedFilter) => void;
}) {
  const now = new Date();
  // Older servers send none, so the tab shows the lists, as it did before.
  const posts = data.posts ?? [];
  const filters = feedFilters({
    posts,
    birthdays: data.birthdays,
    hasLists: data.registries.length > 0 || data.shared.length > 0,
    today: data.today,
  });
  const quiet = filters.length === 0;
  const filter = readFeedFilter(picked, filters);
  const birthdays =
    filter === "all" ? feedBirthdays(data.birthdays, data.today) : filter === "birthdays" ? sortBirthdays(data.birthdays) : [];
  const shownPosts = filter === "all" ? posts : filter === "items" ? posts.filter(hasNewItems) : [];

  return (
    <View style={{ gap: spacing.lg }}>
      {filters.length > 1 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          // To the screen's edges, past the page's padding.
          style={[CHIP_ROW.style, { marginHorizontal: -spacing.lg }]}
          contentContainerStyle={[CHIP_ROW.contentContainerStyle, { paddingHorizontal: spacing.lg }]}
        >
          {filters.map((id) => (
            <Chip key={id} label={FEED_FILTER_LABELS[id]} selected={filter === id} onPress={() => onPick(id)} />
          ))}
        </ScrollView>
      ) : null}

      {data.people.length === 0 ? (
        <EmptyState
          icon="people"
          title="You're not following anyone yet"
          message="Follow friends to see what's new with them here."
        />
      ) : null}

      {quiet || filter === "lists" ? (
        <View style={{ gap: spacing.xl }}>
          {quiet && data.birthdays.length > 0 ? (
            <Section title="Birthdays coming up">
              {sortBirthdays(data.birthdays).map((birthday, index) => (
                <View key={birthday.key}>
                  {index > 0 ? <Divider inset={52} /> : null}
                  <NavRow
                    icon="cake"
                    label={birthday.parentName ? `${birthday.name} · ${birthday.parentName}'s list` : birthday.name}
                    detail={`${birthdayCountdown(birthday.date, data.today)} · ${formatBirthdayDate(birthday.date)}`}
                    external
                    onPress={() => open(birthday.href)}
                  />
                </View>
              ))}
            </Section>
          ) : null}
          {data.people.length > 0 && data.registries.length === 0 ? (
            <EmptyState
              icon="gift"
              title="No lists yet"
              message={
                data.people.some((p) => p.status === "approved")
                  ? "The people you follow haven't shared any lists yet."
                  : "Their lists show here once they approve you."
              }
            />
          ) : null}
          {quiet && data.posts && data.registries.length > 0 ? (
            <Text variant="subhead" tone="tertiary">
              Nothing new in the last month.
            </Text>
          ) : null}
          <AllLists data={data} />
        </View>
      ) : (
        <View style={{ gap: spacing.md }}>
          {birthdays.map((birthday) => (
            <BirthdayPost key={birthday.key} birthday={birthday} today={data.today} />
          ))}
          {shownPosts.map((post) => (
            <FriendsPostCard key={post.id} post={post} now={now} />
          ))}
        </View>
      )}
    </View>
  );
}

/** Every list the person can see: lists shared with their groups, then everyone's, by date. */
function AllLists({ data }: { data: FollowingTabData }) {
  const sorted = sortListedRegistries(data.registries, data.today);
  const groups = [
    { title: "Shared with your groups", registries: sortListedRegistries(data.shared, data.today) },
    { title: "Coming up", registries: sorted.filter((r) => r.event_date !== null && !isPastEvent(r, data.today)) },
    { title: "Anytime", registries: sorted.filter((r) => r.event_date === null) },
    { title: "Past events", registries: sorted.filter((r) => isPastEvent(r, data.today)) },
  ];
  return groups
    .filter((group) => group.registries.length > 0)
    .map((group) => (
      <HomeSection key={group.title} title={group.title}>
        <Grid gap={spacing.sm}>
          {group.registries.map((registry) => (
            <RegistryCard
              key={registry.slug}
              registry={registry}
              owner={displayName(registry.owner)}
              today={data.today}
              extra={"groupNames" in registry ? (registry.groupNames as string[]).join(", ") : undefined}
            />
          ))}
        </Grid>
      </HomeSection>
    ));
}

function RegistryCard({
  registry,
  owner,
  today,
  extra,
  style,
}: {
  registry: ListedRegistry;
  owner: string;
  today: string;
  extra?: string;
  /** Lets a grid make the cards in a row the same height. */
  style?: StyleProp<ViewStyle>;
}) {
  const theme = useTheme();
  const past = isPastEvent(registry, today);
  return (
    <Card onPress={() => open(`/r/${registry.slug}`)} accessibilityRole="button" style={[{ opacity: past ? 0.7 : 1 }, style]}>
      <View style={{ flexDirection: "row", gap: spacing.md, alignItems: "center" }}>
        <ListSwatch look={listedLook(registry)} size={48} />
        <View style={{ flex: 1, gap: 4 }}>
          <Text variant="headline">{registry.title}</Text>
          <Text variant="footnote" tone="secondary">
            {owner}
            {extra ? ` · ${extra}` : ""}
          </Text>
          <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>
            <Pill label={listKindLabel(registry.registry_type ?? "baby", registry.event_type)} tone="accent" />
            {registry.event_date ? (
              <Pill
                label={new Date(`${registry.event_date}T00:00:00`).toLocaleDateString("en-US", {
                  month: "short",
                  day: "numeric",
                  year: "numeric",
                })}
                tone="tint"
                icon="calendar"
              />
            ) : null}
            {registry.listed_for ? <Pill label={LISTED_FOR_LABELS[registry.listed_for]} tone="neutral" /> : null}
            {past ? <Pill label="Past" tone="neutral" /> : null}
          </View>
        </View>
        <Icon name="external" size={15} color={theme.textTertiary} />
      </View>
    </Card>
  );
}

/** "Find people": the website's PeopleSearch. */
function PeopleSearch({ autoFocus = false }: { autoFocus?: boolean }) {
  const theme = useTheme();
  const { run } = useRunPeopleAction();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<{ query: string; kind?: "name" | "email"; list: SearchResult[] } | null>(null);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [invite, setInvite] = useState<"idle" | "sending" | "sent">("idle");
  // Counts searches, so an answer that arrives after a newer search started
  // is ignored, as on the website.
  const latest = useRef(0);
  const isEmailQuery = query.includes("@");

  async function search(text: string) {
    const request = ++latest.current;
    setSearching(true);
    setError(null);
    setInvite("idle");
    try {
      const response = await searchPeople(text);
      if (request !== latest.current) return;
      setResults({ query: text.trim(), kind: response.kind, list: response.results });
    } catch (e) {
      if (request !== latest.current) return;
      setError(errorMessage(e));
    } finally {
      if (request === latest.current) setSearching(false);
    }
  }

  // Names search as you type, after a pause. Email addresses wait for Look up.
  useEffect(() => {
    if (isEmailQuery || query.trim().length < MIN_NAME_LENGTH) return;
    const timer = setTimeout(() => search(query), 350);
    return () => clearTimeout(timer);
  }, [query, isEmailQuery]);

  // Nothing shows under the box until someone types.
  const hint = !isEmailQuery ? null : looksLikeEmail(query) ? "Tap Look up." : "Type the whole email address.";
  const showEmpty = results && results.list.length === 0 && !searching;

  async function follow(person: SearchResult) {
    const name = displayName(person);
    const go = async (action: string, next: SearchResult["state"]) => {
      try {
        const result = await run(action, person.public_id);
        haptic("success");
        offerPhotoAsk(`search-${person.public_id}`, result, name);
        setResults((r) =>
          r ? { ...r, list: r.list.map((p) => (p.public_id === person.public_id ? { ...p, state: next } : p)) } : r
        );
      } catch (e) {
        Alert.alert("That didn't work", errorMessage(e));
      }
    };
    // Someone you already follow shows as "Following" with no button, as on
    // the website. Unfollowing is on the Account screen.
    if (person.state === "none") go("follows.requestFollow", "pending");
    else if (person.state === "pending")
      Alert.alert(`Withdraw your request to follow ${name}?`, undefined, [
        { text: "Keep it", style: "cancel" },
        { text: "Withdraw", style: "destructive", onPress: () => go("follows.cancelFollow", "none") },
      ]);
  }

  return (
    <View style={{ gap: spacing.sm }}>
      <View style={{ flexDirection: "row", gap: spacing.sm, alignItems: "flex-end" }}>
        <View style={{ flex: 1 }}>
          <Field
            label="Find people"
            autoFocus={autoFocus}
            value={query}
            onChangeText={(text) => {
              setQuery(text);
              // An email address is looked up only when it's whole, so what
              // showed for the last one goes as soon as it changes. So does
              // everything once the text is too short to search, as on the website.
              if (text.includes("@") || text.trim().length < MIN_NAME_LENGTH) {
                latest.current++;
                setSearching(false);
                setResults(null);
                setError(null);
                setInvite("idle");
              }
            }}
            placeholder="Name or email address"
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
            onSubmitEditing={() => (isEmailQuery ? looksLikeEmail(query) : query.trim().length >= MIN_NAME_LENGTH) && search(query)}
          />
        </View>
        {isEmailQuery ? (
          <Button title="Look up" size="medium" variant="secondary" disabled={!looksLikeEmail(query) || searching} onPress={() => search(query)} />
        ) : null}
      </View>
      {hint ? (
        <Text variant="footnote" tone="tertiary">
          {hint}
        </Text>
      ) : null}
      {searching ? (
        <Text variant="footnote" tone="tertiary">
          Searching...
        </Text>
      ) : null}
      {error ? (
        <Text variant="footnote" tone="danger">
          {error}
        </Text>
      ) : null}
      {showEmpty && results.kind === "email" ? (
        <Card>
          {invite === "sent" ? (
            <>
              <Text variant="footnote" tone="secondary">
                Invite sent to <Text variant="footnote" style={{ fontWeight: "600" }}>{results.query}</Text>.
              </Text>
              <PhotoAskLine spot="search-invite" />
            </>
          ) : (
            <>
              <Text variant="footnote" tone="secondary">
                No one found with{" "}
                <Text variant="footnote" style={{ fontWeight: "600" }}>
                  {results.query}
                </Text>
                . Invite them to follow each other? They'll see your email address.
              </Text>
              <Button
                title="Send invite"
                size="small"
                loading={invite === "sending"}
                onPress={async () => {
                  setInvite("sending");
                  try {
                    const result = await run("followInvites.sendFollowInvite", results.query);
                    setInvite("sent");
                    offerPhotoAsk("search-invite", result);
                    haptic("success");
                  } catch (e) {
                    setInvite("idle");
                    setError(errorMessage(e));
                  }
                }}
              />
              <PreviewEmailToggle action="emailPreviews.previewFollowInvite" args={[]} />
            </>
          )}
        </Card>
      ) : null}
      {results && results.list.length > 0 ? (
        <Section>
          {results.list.map((person, index) => (
            <View key={person.public_id}>
              {index > 0 ? <Divider inset={spacing.lg} /> : null}
              <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.md }}>
                <ProfileAvatar name={displayName(person)} photoUrl={person.photoUrl} size={40} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text variant="subhead" style={{ fontWeight: "600" }} accessibilityRole="link" onPress={() => open(profilePath(person))}>
                    {displayName(person)}
                  </Text>
                  {/* The line under the name, in the website's words. */}
                  {person.state === "self" || person.state === "pending" ? (
                    <Text variant="footnote" tone="tertiary">
                      {person.state === "self" ? "That's you" : "Waiting for approval · "}
                      {person.state === "pending" ? (
                        <Text
                          variant="footnote"
                          tone="tint"
                          style={{ fontWeight: "600" }}
                          accessibilityRole="button"
                          accessibilityLabel={`Withdraw your request to follow ${displayName(person)}`}
                          onPress={() => follow(person)}
                        >
                          Withdraw
                        </Text>
                      ) : null}
                    </Text>
                  ) : null}
                </View>
                {person.state === "self" ? null : person.state === "approved" ? (
                  <View style={{ flexDirection: "row", gap: 4, alignItems: "center" }}>
                    <Icon name="check" size={13} color={theme.textTertiary} />
                    <Text variant="footnote" tone="tertiary">
                      Following
                    </Text>
                  </View>
                ) : (
                  <Button
                    title={person.state === "none" ? "Follow" : "Requested"}
                    size="small"
                    variant={person.state === "none" ? "primary" : "secondary"}
                    onPress={() => follow(person)}
                  />
                )}
              </View>
              <PhotoAskLine spot={`search-${person.public_id}`} style={{ margin: spacing.md, marginTop: 0 }} />
            </View>
          ))}
        </Section>
      ) : null}
      {/* An email address that finds nobody has its own answer, the invite above. */}
      {results && results.kind !== "email" && !searching && !error ? (
        <Text variant="footnote" tone="tertiary">
          {showEmpty ? "No one found." : "Can't find someone?"} They may be hidden from search. Enter their email to invite them, or ask for their profile link.
        </Text>
      ) : null}
    </View>
  );
}
