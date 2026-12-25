// The Saved tab, in the website's four views (src/components/saved-views.tsx):
// "For me", every item on every list you own, once each, with the lists it's
// on (src/components/saved-items.tsx); "Inspiration", things to come
// back to, such as a reel (src/components/inspiration.tsx), and "Gift ideas",
// gifts you might give other people, which only you can see (src/components/gift-ideas.tsx); and
// "Given", the gifts you've given on other people's lists
// (src/components/gifts-given.tsx).

import { router, Stack, useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useMemo, useState } from "react";
import { FlatList, Linking, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";

import { groupByRecipient, groupHeading, groupName, ideaCount, type GiftIdea } from "@shared/gift-ideas";
import { formatReservedUntil } from "@shared/gifts";
import { GIFTS_GIVEN_INTRO, givenEmptyMessage, givenGiftLine, type GivenGift, type GivenList } from "@shared/gifts-given";
import { INSPIRATION_INTRO, inspirationName, inspirationSite, isSocialPost, type Inspiration } from "@shared/inspiration";
import type { SavedItem, SavedList } from "@shared/saved-items-types";

import { ChoiceSheet } from "@/components/choice-sheet";
import { GiftThanksLine } from "@/components/gift-thanks";
import { Icon } from "@/components/icon";
import { IdeaPerson } from "@/components/idea-person";
import { ItemImage } from "@/components/item-image";
import { Button, Chip, CHIP_ROW, EmptyState, ErrorState, Field, haptic, IconButton, LoadingState, Pill, Text } from "@/components/ui";
import { UpdateFailedNotice, updatingHeader, useUpdateStatus } from "@/components/update-status";
import { errorMessage } from "@/lib/data";
import { formatPrice } from "@/lib/format";
import { usePullToRefresh } from "@/lib/pull-to-refresh";
import {
  setSavedNotice,
  storeDomain,
  useDismissWishlistPrompt,
  useGiftIdeas,
  useGiftsGiven,
  useIdeaPeople,
  useInspirations,
  useLinkIdeaPerson,
  useSavedItems,
  useSavedNotice,
  useSetIdeaBought,
  useStartWishlist,
} from "@/lib/saved-data";
import { radius, spacing, useTheme } from "@/lib/theme";
import { pageContent } from "@/lib/layout";
import { openSite } from "@/lib/web";

type View_ = "items" | "inspiration" | "ideas" | "given";

const VIEW_LABELS: Record<View_, string> = { items: "For me", inspiration: "Inspiration", ideas: "Gift ideas", given: "Given" };

export default function SavedScreen() {
  // A tapped notification about a thank-you opens Given ("/saved?tab=given"),
  // and a gift idea reminder opens Gift ideas, with the time of the tap in
  // `at` (src/components/saved-ideas-link.tsx).
  const { tab, at } = useLocalSearchParams<{ tab?: string; at?: string }>();
  const asked = tab === "given" || tab === "ideas" || tab === "inspiration" ? tab : null;
  const [view, setView] = useState<View_>(asked ?? "items");
  const visit = `${tab ?? ""}:${at ?? ""}`;
  const [openedVisit, setOpenedVisit] = useState(visit);
  if (visit !== openedVisit) {
    setOpenedVisit(visit);
    if (asked) setView(asked);
  }
  // The key of the person whose gift ideas are shown, or null for everyone's.
  // Ideas saved without a person have the key "". It's kept here so the +
  // button can start a new idea for that person, as the website does.
  const [person, setPerson] = useState<string | null>(null);
  const [personName, setPersonName] = useState<string | null>(null);

  return (
    <>
      <Stack.Screen
        options={{
          // Given has nothing to add: a gift is given on someone else's list.
          headerRight: view === "given" ? () => null : () => (
            <IconButton
              icon="add"
              accessibilityLabel={view === "items" ? "Save an item" : view === "inspiration" ? "Save inspiration" : "Save a gift idea"}
              onPress={() =>
                view === "items"
                  ? router.push("/add")
                  : view === "inspiration"
                  ? openInspiration()
                  : router.push(personName ? { pathname: "/idea", params: { recipient: personName } } : "/idea")
              }
            />
          ),
        }}
      />
      {view === "items" ? (
        <SavedItems view={view} onView={setView} />
      ) : view === "inspiration" ? (
        <InspirationSaves view={view} onView={setView} />
      ) : view === "given" ? (
        <GiftsGiven view={view} onView={setView} />
      ) : (
        <GiftIdeas
          view={view}
          onView={setView}
          person={person}
          onPerson={(key, name) => {
            setPerson(key);
            setPersonName(name);
          }}
        />
      )}
    </>
  );
}

function ViewSwitch({ view, onView }: { view: View_; onView: (view: View_) => void }) {
  const theme = useTheme();
  return (
    <View style={[styles.segments, { backgroundColor: theme.surfaceAlt }]}>
      {(["items", "inspiration", "ideas", "given"] as const).map((v) => {
        const selected = view === v;
        return (
          <Pressable
            key={v}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => {
              haptic();
              onView(v);
            }}
            style={[styles.segment, selected && { backgroundColor: theme.surface }]}
          >
            <Text
              variant="subhead"
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
              style={{ fontWeight: selected ? "600" : "500", color: selected ? theme.text : theme.textSecondary }}
            >
              {VIEW_LABELS[v]}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** What the last change did, read out by screen readers when it changes. */
function NoticeLine({ text }: { text: string }) {
  if (!text) return null;
  return (
    <Text variant="footnote" tone="secondary" accessibilityLiveRegion="polite">
      {text}
    </Text>
  );
}

// ---------------------------------------------------------------------------
// For me
// ---------------------------------------------------------------------------

type Status = "wanted" | "gifted" | "all";

/** "Gifted" also holds the items you marked as having, as on the website. */
function matchesStatus(item: SavedItem, status: Status) {
  if (status === "all") return true;
  if (status === "wanted") return item.status === "wanted";
  return item.status !== "wanted";
}

function SavedItems({ view, onView }: { view: View_; onView: (view: View_) => void }) {
  const theme = useTheme();
  const saved = useSavedItems();
  const pull = usePullToRefresh(saved.refetch);
  const update = useUpdateStatus(saved, pull.refreshing);
  const start = useStartWishlist();
  const dismissPrompt = useDismissWishlistPrompt();
  const notice = useSavedNotice("items");
  const [status, setStatus] = useState<Status>("wanted");
  // The one list to show, or null for all of them.
  const [listFilter, setListFilter] = useState<string | null>(null);
  const [choosingList, setChoosingList] = useState(false);
  const [search, setSearch] = useState("");
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [startError, setStartError] = useState("");

  const data = saved.data;
  const listsById = useMemo(() => new Map((data?.lists ?? []).map((l) => [l.id, l])), [data?.lists]);
  const query = search.trim().toLowerCase();
  // A list deleted since it was picked counts as no choice.
  const onlyList = (listFilter && listsById.get(listFilter)) || null;
  // The counts follow the list and the search, as on the website.
  const matching = (data?.items ?? []).filter(
    (i) => (!onlyList || i.listIds.includes(onlyList.id)) && (!query || i.title.toLowerCase().includes(query))
  );
  const counts = {
    wanted: matching.filter((i) => matchesStatus(i, "wanted")).length,
    gifted: matching.filter((i) => matchesStatus(i, "gifted")).length,
    all: matching.length,
  };
  const shown = matching.filter((i) => matchesStatus(i, status));
  const hasOwnWishlist = (data?.lists ?? []).some((l) => l.isOwnWishlist);
  const showWishlistPrompt = Boolean(data) && !hasOwnWishlist && !data?.wishlistPromptClosed;
  const hidesSome = (data?.lists ?? []).some((l) => l.hidesReservations);

  // Opens the new wishlist, as on the website. It has no items yet, so the
  // only sign here would be the callout going away.
  function startWishlist() {
    setStartError("");
    start.mutate(undefined, {
      onSuccess: ({ registryId }) => {
        haptic("success");
        if (registryId) router.push({ pathname: "/registry/[id]", params: { id: registryId } });
      },
      onError: (e) => setStartError(errorMessage(e) || "Your wishlist wasn't made. Try again in a moment."),
    });
  }

  // For someone who only keeps a registry or a child's list.
  function closeWishlistPrompt() {
    setStartError("");
    dismissPrompt.mutate(undefined, {
      onError: (e) => setStartError(errorMessage(e) || "That didn't save. Try again in a moment."),
    });
  }

  function bulk(mode: "add" | "remove") {
    if (selected.size === 0) return;
    setSavedNotice("items", "");
    router.push({ pathname: "/place-items", params: { mode, items: [...selected].join(",") } });
    setSelecting(false);
    setSelected(new Set());
  }

  const header = (
    <View style={{ gap: spacing.md, marginBottom: spacing.sm }}>
      <Stack.Screen options={updatingHeader(update, theme.textSecondary, { largeTitle: true })} />
      <ViewSwitch view={view} onView={onView} />
      {update === "failed" ? <UpdateFailedNotice onRetry={() => saved.refetch()} /> : null}
      {showWishlistPrompt ? (
        <View style={[styles.callout, { backgroundColor: theme.tintSoft }]}>
          <View style={{ flexDirection: "row", alignItems: "flex-start", gap: spacing.sm }}>
            <Text variant="headline" style={{ flex: 1 }}>
              Start your wishlist
            </Text>
            <IconButton icon="close" size={18} color={theme.textTertiary} accessibilityLabel="Close" onPress={closeWishlistPrompt} />
          </View>
          <Text variant="footnote" tone="secondary">
            One list for birthdays, Christmas and any other day.
          </Text>
          {startError ? (
            <Text variant="footnote" tone="danger" accessibilityLiveRegion="polite">
              {startError}
            </Text>
          ) : null}
          <Button title="Start my wishlist" size="medium" loading={start.isPending} onPress={startWishlist} />
        </View>
      ) : null}
      {data && data.items.length > 0 ? (
        <>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} {...CHIP_ROW}>
            <Chip label="Still wanted" count={counts.wanted} selected={status === "wanted"} onPress={() => setStatus("wanted")} />
            <Chip label="Gifted" count={counts.gifted} selected={status === "gifted"} onPress={() => setStatus("gifted")} />
            <Chip label="All" count={counts.all} selected={status === "all"} onPress={() => setStatus("all")} />
          </ScrollView>
          {data.lists.length > 1 ? (
            <Button
              title={onlyList?.title ?? "All lists"}
              icon="chevronDown"
              size="small"
              variant="secondary"
              accessibilityLabel={`Which list to show: ${onlyList?.title ?? "All lists"}`}
              onPress={() => setChoosingList(true)}
              style={{ alignSelf: "flex-start", maxWidth: "100%" }}
            />
          ) : null}
          <View style={{ flexDirection: "row", gap: spacing.sm, alignItems: "center" }}>
            <View style={{ flex: 1 }}>
              <Field
                value={search}
                onChangeText={setSearch}
                placeholder="Search by name"
                leading={<Icon name="search" size={16} color={theme.textTertiary} />}
                returnKeyType="search"
                accessibilityLabel="Search your saved items"
              />
            </View>
            <Button
              title={selecting ? "Done" : "Select"}
              size="small"
              variant="ghost"
              onPress={() => {
                setSelecting(!selecting);
                setSelected(new Set());
              }}
            />
          </View>
          {hidesSome ? (
            <View style={{ flexDirection: "row", gap: 6, alignItems: "flex-start" }}>
              <Icon name="eyeSlash" size={15} color={theme.textTertiary} />
              <Text variant="footnote" tone="tertiary" style={{ flex: 1 }}>
                On lists where you hide what&apos;s been reserved, items show as still wanted until their gifts are revealed.
              </Text>
            </View>
          ) : null}
          {selecting ? (
            <Button
              title={shown.every((i) => selected.has(i.id)) && shown.length > 0 ? "Select none" : "Select all shown"}
              size="small"
              variant="ghost"
              onPress={() =>
                setSelected(shown.every((i) => selected.has(i.id)) ? new Set() : new Set(shown.map((i) => i.id)))
              }
            />
          ) : null}
          <NoticeLine text={notice} />
        </>
      ) : (
        <NoticeLine text={notice} />
      )}
    </View>
  );

  let noMatches = "";
  if (query) noMatches = `Nothing matches “${search.trim()}”${onlyList ? ` on ${onlyList.title}` : ""}.`;
  else if (onlyList && matching.length === 0) noMatches = `Nothing on ${onlyList.title} yet.`;
  else if (status === "wanted") noMatches = "Nothing still wanted. Everything is gifted or you have it.";
  else if (status === "gifted") noMatches = "No gifts yet.";

  return (
    <View style={{ flex: 1 }}>
      <FlatList
        data={shown}
        keyExtractor={(i) => i.id}
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: theme.background }}
        contentContainerStyle={pageContent({ padding: spacing.lg, gap: spacing.sm, paddingBottom: selecting ? 160 : 120, flexGrow: 1 })}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            {...pull}
            tintColor={theme.tint}
          />
        }
        ListHeaderComponent={header}
        renderItem={({ item }) => (
          <SavedItemRow
            item={item}
            lists={item.listIds.map((id) => listsById.get(id)).filter((l): l is SavedList => Boolean(l))}
            selecting={selecting}
            selected={selected.has(item.id)}
            onPress={() => {
              if (selecting) {
                const next = new Set(selected);
                if (next.has(item.id)) next.delete(item.id);
                else next.add(item.id);
                setSelected(next);
              } else {
                setSavedNotice("items", "");
                router.push({ pathname: "/saved-item", params: { id: item.id } });
              }
            }}
          />
        )}
        ListEmptyComponent={
          saved.isPending ? (
            <LoadingState />
          ) : saved.isError ? (
            <ErrorState message={errorMessage(saved.error)} onRetry={() => saved.refetch()} />
          ) : (data?.items.length ?? 0) === 0 ? (
            <EmptyState
              icon="bookmark"
              title="Nothing saved yet"
              message={
                (data?.lists.length ?? 0) > 0 ? "Share a link to Regibee from any store's app, or tap +." : undefined
              }
            />
          ) : (
            <EmptyState
              icon="search"
              title={noMatches}
              action={
                <Button
                  title="Show everything"
                  variant="secondary"
                  size="medium"
                  onPress={() => {
                    setStatus("all");
                    setListFilter(null);
                    setSearch("");
                  }}
                />
              }
            />
          )
        }
      />
      <ChoiceSheet
        visible={choosingList}
        onClose={() => setChoosingList(false)}
        title="Which list to show"
        choices={[
          { key: "all", label: "All lists", selected: !onlyList, onPress: () => setListFilter(null) },
          ...(data?.lists ?? []).map((list) => ({
            key: list.id,
            label: list.title,
            selected: onlyList?.id === list.id,
            onPress: () => setListFilter(list.id),
          })),
        ]}
      />
      {selecting ? (
        <View style={[styles.toolbar, { backgroundColor: theme.surface, borderTopColor: theme.border }]}>
          <Text variant="footnote" tone="secondary">
            {selected.size} selected
          </Text>
          <View style={{ flexDirection: "row", gap: spacing.sm }}>
            <Button title="Add to list…" size="small" disabled={selected.size === 0} onPress={() => bulk("add")} />
            <Button title="Remove from list…" size="small" variant="secondary" disabled={selected.size === 0} onPress={() => bulk("remove")} />
          </View>
        </View>
      ) : null}
    </View>
  );
}

function SavedItemRow({
  item,
  lists,
  selecting,
  selected,
  onPress,
}: {
  item: SavedItem;
  lists: SavedList[];
  selecting: boolean;
  selected: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  const meta = [item.price != null ? formatPrice(item.price) : null, storeDomain(item.externalUrl)].filter(Boolean).join(" · ");
  return (
    <Pressable
      accessibilityRole={selecting ? "checkbox" : "button"}
      accessibilityState={selecting ? { checked: selected } : undefined}
      accessibilityHint={selecting ? undefined : "Opens the lists it's on"}
      onPress={() => {
        haptic();
        onPress();
      }}
      style={({ pressed }) => [
        styles.row,
        { backgroundColor: pressed ? theme.surfaceAlt : theme.surface, borderColor: selected ? theme.tint : theme.border },
      ]}
    >
      {selecting ? <Icon name={selected ? "checkbox" : "checkboxEmpty"} size={22} color={selected ? theme.tint : theme.textTertiary} /> : null}
      <ItemImage uri={item.imageUrl} size={56} art={{ title: item.title, giftArt: item.giftArt }} />
      <View style={{ flex: 1, gap: 4 }}>
        <Text variant="subhead" numberOfLines={2} style={{ fontWeight: "500" }}>
          {item.title}
        </Text>
        {meta ? (
          <Text variant="footnote" tone="tertiary" numberOfLines={1}>
            {meta}
          </Text>
        ) : null}
        {item.status !== "wanted" ? (
          <View style={{ flexDirection: "row" }}>
            {item.status === "gifted" ? <Pill label="Gifted" tone="success" /> : <Pill label="You have it" tone="neutral" />}
          </View>
        ) : null}
        {/* Each list's name opens that list, as on the website. While
            choosing items a tap anywhere picks the item instead. */}
        <View accessibilityLabel="On these lists" style={{ flexDirection: "row", flexWrap: "wrap", gap: 4 }}>
          {lists.map((list) =>
            selecting ? (
              <View key={list.id} style={[styles.listChip, { backgroundColor: theme.surfaceAlt }]}>
                <Text variant="caption" tone="secondary" numberOfLines={1}>
                  {list.title}
                </Text>
              </View>
            ) : (
              <Pressable
                key={list.id}
                accessibilityRole="link"
                accessibilityLabel={`Open ${list.title}`}
                hitSlop={4}
                onPress={() => {
                  haptic();
                  router.push({ pathname: "/registry/[id]", params: { id: list.id } });
                }}
                style={({ pressed }) => [styles.listChip, { backgroundColor: theme.surfaceAlt, opacity: pressed ? 0.6 : 1 }]}
              >
                <Text variant="caption" tone="secondary" numberOfLines={1}>
                  {list.title}
                </Text>
              </Pressable>
            )
          )}
        </View>
      </View>
      {!selecting ? <Icon name="chevronRight" size={14} color={theme.textTertiary} /> : null}
    </Pressable>
  );
}

// ---------------------------------------------------------------------------
// Inspiration
// ---------------------------------------------------------------------------

/** The form for a new save, or for changing the one with this id. */
function openInspiration(id?: string) {
  setSavedNotice("inspiration", "");
  router.push(id ? { pathname: "/inspiration", params: { id } } : "/inspiration");
}

function InspirationSaves({ view, onView }: { view: View_; onView: (view: View_) => void }) {
  const theme = useTheme();
  const saves = useInspirations();
  const pull = usePullToRefresh(saves.refetch);
  const update = useUpdateStatus(saves, pull.refreshing);
  const notice = useSavedNotice("inspiration");

  return (
    <FlatList
      data={saves.data ?? []}
      keyExtractor={(save) => save.id}
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: theme.background }}
      contentContainerStyle={pageContent({ padding: spacing.lg, gap: spacing.sm, paddingBottom: 120, flexGrow: 1 })}
      refreshControl={<RefreshControl {...pull} tintColor={theme.tint} />}
      ListHeaderComponent={
        <View style={{ gap: spacing.md, marginBottom: spacing.sm }}>
          <Stack.Screen options={updatingHeader(update, theme.textSecondary, { largeTitle: true })} />
          <ViewSwitch view={view} onView={onView} />
          {update === "failed" ? <UpdateFailedNotice onRetry={() => saves.refetch()} /> : null}
          <View style={{ flexDirection: "row", gap: 6, alignItems: "flex-start" }}>
            <Icon name="lock" size={15} color={theme.textSecondary} />
            <Text variant="subhead" tone="secondary" style={{ flex: 1 }}>
              {INSPIRATION_INTRO}
            </Text>
          </View>
          <NoticeLine text={notice} />
        </View>
      }
      renderItem={({ item }) => <InspirationCard save={item} />}
      ListEmptyComponent={
        saves.isPending ? (
          <LoadingState />
        ) : saves.isError ? (
          <ErrorState message={errorMessage(saves.error)} onRetry={() => saves.refetch()} />
        ) : (
          <EmptyState
            icon="bookmark"
            title="Nothing saved yet"
            message="In Instagram or TikTok, tap Share and pick Regibee."
            action={<Button title="Save inspiration" icon="add" onPress={() => openInspiration()} />}
          />
        )
      }
    />
  );
}

/** A tap opens the video or page, in its own app when the phone has it. A save with no link opens to edit. */
function InspirationCard({ save }: { save: Inspiration }) {
  const theme = useTheme();
  const name = inspirationName(save);
  const site = inspirationSite(save.url);
  return (
    <View style={[styles.saveCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
      <Pressable
        accessibilityRole={save.url ? "link" : "button"}
        accessibilityHint={save.url ? `Opens it on ${site}` : "Opens it to edit"}
        onPress={() => {
          haptic();
          if (!save.url) return openInspiration(save.id);
          Linking.openURL(save.url).catch(() => setSavedNotice("inspiration", "That link didn't open."));
        }}
        style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: spacing.md, opacity: pressed ? 0.6 : 1 })}
      >
        <View style={[styles.fundTile, { backgroundColor: theme.tintSoft }]}>
          <Icon name={isSocialPost(save.url) ? "video" : save.url ? "link" : "document"} size={24} color={theme.tint} />
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <Text variant="subhead" numberOfLines={2} style={{ fontWeight: "500" }}>
            {name}
          </Text>
          {site && site !== name ? (
            <Text variant="footnote" tone="tertiary" numberOfLines={1}>
              {site}
            </Text>
          ) : null}
          {save.note ? (
            <Text variant="footnote" tone="secondary" numberOfLines={4}>
              {save.note}
            </Text>
          ) : null}
        </View>
      </Pressable>
      <View style={{ flexDirection: "row", justifyContent: "space-between", gap: spacing.sm }}>
        {/* Only the product goes on the list, so the form opens empty. */}
        <Button
          title="Add to a wishlist"
          size="small"
          variant="secondary"
          accessibilityLabel={`Add to a wishlist: a product from ${name}`}
          onPress={() => {
            setSavedNotice("inspiration", "");
            router.push({ pathname: "/add", params: { from: "inspiration" } });
          }}
        />
        <Button title="Edit" size="small" variant="ghost" accessibilityLabel={`Edit ${name}`} onPress={() => openInspiration(save.id)} />
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Gift ideas
// ---------------------------------------------------------------------------

function GiftIdeas({
  view,
  onView,
  person,
  onPerson,
}: {
  view: View_;
  onView: (view: View_) => void;
  /** The key of the person whose ideas are shown, or null for everyone's. */
  person: string | null;
  /** Hears the person's key and their name as typed. Both null for everyone. */
  onPerson: (key: string | null, name: string | null) => void;
}) {
  const theme = useTheme();
  const ideas = useGiftIdeas();
  const pull = usePullToRefresh(ideas.refetch);
  const update = useUpdateStatus(ideas, pull.refreshing);
  const bought = useSetIdeaBought();
  const ideaPeople = useIdeaPeople();
  const link = useLinkIdeaPerson();
  const notice = useSavedNotice("ideas");
  const groups = useMemo(() => groupByRecipient(ideas.data ?? []), [ideas.data]);
  // A person whose last idea was deleted drops back to everyone.
  const chosen = person === null ? null : (groups.find((g) => g.key === person) ?? null);
  const shownGroups = chosen ? [chosen] : groups;

  return (
    <FlatList
      data={shownGroups}
      keyExtractor={(g) => `person:${g.key}`}
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: theme.background }}
      contentContainerStyle={pageContent({ padding: spacing.lg, gap: spacing.lg, paddingBottom: 120, flexGrow: 1 })}
      refreshControl={
        <RefreshControl
          {...pull}
          tintColor={theme.tint}
        />
      }
      ListHeaderComponent={
        <View style={{ gap: spacing.md }}>
          <Stack.Screen options={updatingHeader(update, theme.textSecondary, { largeTitle: true })} />
          <ViewSwitch view={view} onView={onView} />
          {update === "failed" ? <UpdateFailedNotice onRetry={() => ideas.refetch()} /> : null}
          <View style={{ flexDirection: "row", gap: 6, alignItems: "flex-start" }}>
            <Icon name="lock" size={15} color={theme.textSecondary} />
            <Text variant="subhead" tone="secondary" style={{ flex: 1 }}>
              Gifts you might give other people. Only you can see these.
            </Text>
          </View>
          {groups.length > 1 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} {...CHIP_ROW}>
              <Chip
                label="Everyone"
                count={(ideas.data ?? []).filter((i) => !i.boughtAt).length}
                selected={!chosen}
                onPress={() => onPerson(null, null)}
              />
              {groups.map((g) => (
                <Chip
                  key={g.key}
                  label={groupName(g)}
                  count={g.openCount}
                  selected={chosen?.key === g.key}
                  onPress={() => onPerson(g.key, g.name || null)}
                />
              ))}
            </ScrollView>
          ) : null}
          <NoticeLine text={notice} />
        </View>
      }
      renderItem={({ item: group }) => {
        const boughtCount = group.ideas.length - group.openCount;
        return (
          <View style={{ gap: spacing.sm }}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm }}>
              <View style={{ flex: 1 }}>
                <Text variant="headline" numberOfLines={1}>
                  {groupHeading(group)}
                </Text>
                <Text variant="footnote" tone="tertiary">
                  {ideaCount(group.openCount)}
                  {boughtCount > 0 ? ` · ${boughtCount} bought` : ""}
                </Text>
                {/* Someone who follows nobody has nobody to pick. */}
                {group.key && ideaPeople.data && ideaPeople.data.people.length > 0 ? (
                  <IdeaPerson
                    recipient={group.name}
                    people={ideaPeople.data.people}
                    linked={ideaPeople.data.links.find((l) => l.recipientKey === group.key)?.publicId ?? null}
                    saving={link.isPending && link.variables?.recipient === group.name}
                    onPick={(person) => {
                      setSavedNotice("ideas", "");
                      link.mutate(
                        { recipient: group.name, publicId: person?.publicId ?? null },
                        {
                          onSuccess: () =>
                            setSavedNotice(
                              "ideas",
                              person
                                ? `We'll remind you of these on ${person.name}'s birthday, profile and invitations.`
                                : `${group.name} isn't linked to a profile now.`
                            ),
                          onError: (e) => setSavedNotice("ideas", errorMessage(e) || "That didn't save. Try again in a moment."),
                        }
                      );
                    }}
                  />
                ) : null}
              </View>
              <Button
                title="Add an idea"
                icon="add"
                size="small"
                variant="ghost"
                accessibilityLabel={group.key ? `Add an idea for ${group.name}` : "Add an idea"}
                onPress={() => {
                  setSavedNotice("ideas", "");
                  router.push({ pathname: "/idea", params: { recipient: group.name } });
                }}
              />
            </View>
            {group.ideas.map((idea) => (
              <IdeaCard
                key={idea.id}
                idea={idea}
                saving={bought.isPending && bought.variables?.id === idea.id}
                onBought={(on) => {
                  setSavedNotice("ideas", "");
                  bought.mutate(
                    { id: idea.id, bought: on },
                    { onError: (e) => setSavedNotice("ideas", errorMessage(e) || "That didn't save. Try again in a moment.") }
                  );
                }}
              />
            ))}
          </View>
        );
      }}
      ListEmptyComponent={
        ideas.isPending ? (
          <LoadingState />
        ) : ideas.isError ? (
          <ErrorState message={errorMessage(ideas.error)} onRetry={() => ideas.refetch()} />
        ) : (
          <EmptyState
            icon="sparkles"
            title="No gift ideas yet"
            action={<Button title="Save a gift idea" icon="add" onPress={() => router.push("/idea")} />}
          />
        )
      }
    />
  );
}

function IdeaCard({ idea, saving, onBought }: { idea: GiftIdea; saving: boolean; onBought: (bought: boolean) => void }) {
  const theme = useTheme();
  const bought = Boolean(idea.boughtAt);
  const meta = [idea.price != null ? formatPrice(idea.price) : null, storeDomain(idea.externalUrl)].filter(Boolean).join(" · ");
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint="Opens the idea to edit it"
      onPress={() => {
        setSavedNotice("ideas", "");
        router.push({ pathname: "/idea", params: { id: idea.id } });
      }}
      style={({ pressed }) => [
        styles.row,
        { backgroundColor: pressed ? theme.surfaceAlt : theme.surface, borderColor: theme.border, opacity: bought ? 0.6 : 1 },
      ]}
    >
      <ItemImage uri={idea.imageUrl} size={56} art={{ title: idea.title }} />
      <View style={{ flex: 1, gap: 4 }}>
        <Text
          variant="subhead"
          numberOfLines={2}
          style={{ fontWeight: "500", textDecorationLine: bought ? "line-through" : "none" }}
          onPress={idea.externalUrl ? () => WebBrowser.openBrowserAsync(idea.externalUrl!) : undefined}
        >
          {idea.title}
        </Text>
        {meta ? (
          <Text variant="footnote" tone="tertiary" numberOfLines={1}>
            {meta}
          </Text>
        ) : null}
        {idea.notes ? (
          <Text variant="footnote" tone="secondary" numberOfLines={3}>
            {idea.notes}
          </Text>
        ) : null}
        {bought ? (
          <View style={{ flexDirection: "row" }}>
            <Pill label="Bought" tone="success" />
          </View>
        ) : null}
      </View>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityLabel={`Bought it: ${idea.title}`}
        accessibilityState={{ checked: bought, busy: saving }}
        hitSlop={10}
        disabled={saving}
        onPress={() => {
          haptic("success");
          onBought(!bought);
        }}
        style={{ alignItems: "center", gap: 2 }}
      >
        <Icon name={bought ? "checkbox" : "checkboxEmpty"} size={24} color={bought ? theme.success : theme.textTertiary} />
        <Text variant="caption" tone="tertiary">
          {saving ? "Saving…" : "Bought it"}
        </Text>
      </Pressable>
    </Pressable>
  );
}

// ---------------------------------------------------------------------------
// Given
// ---------------------------------------------------------------------------

function GiftsGiven({ view, onView }: { view: View_; onView: (view: View_) => void }) {
  const theme = useTheme();
  const given = useGiftsGiven();
  const pull = usePullToRefresh(given.refetch);
  const update = useUpdateStatus(given, pull.refreshing);
  const data = given.data;

  return (
    <FlatList
      data={data?.lists ?? []}
      keyExtractor={(list) => list.id}
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: theme.background }}
      contentContainerStyle={pageContent({ padding: spacing.lg, gap: spacing.xl, paddingBottom: 120, flexGrow: 1 })}
      refreshControl={<RefreshControl {...pull} tintColor={theme.tint} />}
      ListHeaderComponent={
        <View style={{ gap: spacing.md }}>
          <Stack.Screen options={updatingHeader(update, theme.textSecondary, { largeTitle: true })} />
          <ViewSwitch view={view} onView={onView} />
          {update === "failed" ? <UpdateFailedNotice onRetry={() => given.refetch()} /> : null}
          <Text variant="subhead" tone="secondary">
            {GIFTS_GIVEN_INTRO}
          </Text>
        </View>
      }
      renderItem={({ item: list }) => <GivenListSection list={list} />}
      ListEmptyComponent={
        given.isPending ? (
          <LoadingState />
        ) : given.isError ? (
          <ErrorState message={errorMessage(given.error)} onRetry={() => given.refetch()} />
        ) : (
          <EmptyState icon="gift" title="No gifts yet" message={givenEmptyMessage(data?.email ?? null)} />
        )
      }
    />
  );
}

function GivenListSection({ list }: { list: GivenList }) {
  const theme = useTheme();
  return (
    <View style={{ gap: spacing.sm }}>
      {/* A list that's private now has no link. */}
      {list.href ? (
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={`Open ${list.title}`}
          hitSlop={4}
          onPress={() => {
            haptic();
            openSite(list.href!);
          }}
          style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 6, opacity: pressed ? 0.6 : 1 })}
        >
          <Text variant="headline" numberOfLines={1} style={{ flexShrink: 1 }}>
            {list.title}
          </Text>
          <Icon name="chevronRight" size={13} color={theme.textTertiary} />
        </Pressable>
      ) : (
        <Text variant="headline" numberOfLines={1}>
          {list.title}
        </Text>
      )}
      {list.gifts.map((gift) => (
        <GivenGiftRow key={gift.id} gift={gift} />
      ))}
    </View>
  );
}

function GivenGiftRow({ gift }: { gift: GivenGift }) {
  const theme = useTheme();
  const line = givenGiftLine(gift);
  const body = (
    <>
      {gift.kind === "fund" ? (
        <View style={[styles.fundTile, { backgroundColor: theme.tintSoft }]}>
          <Icon name="fund" size={26} color={theme.tint} />
        </View>
      ) : (
        <ItemImage uri={gift.imageUrl} size={56} art={{ title: gift.title }} />
      )}
      <View style={{ flex: 1, gap: 4 }}>
        <Text variant="subhead" numberOfLines={2} style={{ fontWeight: "500" }}>
          {gift.title}
        </Text>
        {line ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            {gift.kind === "group" ? <Icon name="people" size={13} color={theme.textTertiary} /> : null}
            <Text variant="footnote" tone="tertiary" numberOfLines={1} style={{ flexShrink: 1 }}>
              {line}
            </Text>
          </View>
        ) : null}
        {gift.reservedUntil ? (
          <View style={{ flexDirection: "row" }}>
            <Pill label={`Reserved until ${formatReservedUntil(gift.reservedUntil, "short")}`} tone="accent" />
          </View>
        ) : null}
        {gift.message ? (
          <Text variant="footnote" tone="secondary">
            “{gift.message}”
          </Text>
        ) : null}
        {gift.thanks ? <GiftThanksLine thanks={gift.thanks} /> : null}
      </View>
    </>
  );
  // A gift on a list that's private now opens nothing.
  if (!gift.href) {
    return <View style={[styles.row, { backgroundColor: theme.surface, borderColor: theme.border }]}>{body}</View>;
  }
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityHint={gift.kind === "group" ? "Opens the group gift" : "Opens it on the list"}
      onPress={() => {
        haptic();
        openSite(gift.href!);
      }}
      style={({ pressed }) => [styles.row, { backgroundColor: pressed ? theme.surfaceAlt : theme.surface, borderColor: theme.border }]}
    >
      {body}
      <Icon name="chevronRight" size={14} color={theme.textTertiary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  segments: { flexDirection: "row", borderRadius: radius.md, padding: 3 },
  segment: { flex: 1, height: 36, paddingHorizontal: 4, borderRadius: radius.sm + 1, alignItems: "center", justifyContent: "center" },
  callout: { borderRadius: radius.lg, padding: spacing.lg, gap: spacing.sm },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  saveCard: { gap: spacing.md, padding: spacing.md, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth },
  fundTile: { width: 56, height: 56, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  listChip: { maxWidth: 160, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  toolbar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    // The iPhone's tab bar covers the bottom of the page. On Android the page
    // ends above the tabs.
    paddingBottom: Platform.OS === "ios" ? 96 : spacing.md,
    gap: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
