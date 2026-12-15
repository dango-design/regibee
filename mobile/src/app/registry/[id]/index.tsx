// A list's screen: the website's list page (src/app/(protected)/dashboard/registry/[registryId]/page.tsx),
// from the same loader (src/lib/list-page.ts on the website).
//
// The top looks like the page guests see (src/components/wish-list-hero.tsx):
// a band in the list's design (src/components/designed-list.tsx), or in the
// color and pattern the owner chose before designs, with the title, and a card
// hanging off its edge. The card holds how much has been gifted and one short
// row for each thing that needs the owner, such as a linked event or
// suggestions. Each row opens its own screen, so the items start within the
// first screen. The owner's tools are in the header, as on the website's band:
// Share, a crossed-out gift when gifts are hidden from the owner, and the "…"
// menu, which starts with who can open the list and has the Design screen.

import { Image } from "expo-image";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Alert,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  SectionList,
  Share,
  StyleSheet,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { formatShortEventDate, eventTypeLabel } from "@shared/events";
import { defaultEventIcon, eventPattern, photoPlacement } from "@shared/event-design";
import { LIST_ACCESS, PROFILE_AUDIENCE, listAccess, listVisibility, profileAudience } from "@shared/list-access";
import { canShareItems, itemSharePath, itemShareMessage } from "@shared/item-share";
import { designFromHeader, listDesign } from "@shared/list-design";
import { headerChoice, listHeader } from "@shared/list-headers";
import type { SetupStepId } from "@shared/list-setup";
import { listKindLabel } from "@shared/occasions";
import { copyForRegistry } from "@shared/registry-copy";
import { getStore } from "@shared/retailers";
import { coveredQuantity, fundsPosition, listProgress, reservationsHiddenText, type FundsPosition } from "@shared/gifts";

import { BandPattern } from "@/components/band-pattern";
import { useDesignedBand, type ListWords } from "@/components/designed-list";
import { ListDesigner } from "@/components/list-designer";
import { useInvitationColors } from "@/components/invitation/colors";
import { eventIconName } from "@/components/invitation/event-icon";
import { ChoiceSheet } from "@/components/choice-sheet";
import { Icon, type IconName } from "@/components/icon";
import { ItemQuickActions } from "@/components/item-quick-actions";
import { ItemReorderList } from "@/components/item-reorder-list";
import { ItemRow, type ItemActions } from "@/components/item-row";
import { HeaderMenu, type HeaderMenuChoice } from "@/components/header-menu";
import {
  Button,
  Chip,
  CHIP_ROW,
  Divider,
  EmptyState,
  ErrorState,
  haptic,
  IconButton,
  LoadingState,
  Pill,
  ProgressBar,
  Text,
} from "@/components/ui";
import { ListProgressBar, ListProgressKey } from "@/components/list-progress";
import { hasCoverPhoto, ListBandFill, useBandTones } from "@/components/list-band";
import { ListSetupCard } from "@/components/list-setup-card";
import { ElfsterSyncRow } from "@/components/elfster-sync-row";
import { GiftCheckInCard } from "@/components/gift-check-in-card";
import { showToast } from "@/components/toast";
import { GiftProfileDetails, hasGiftProfileDetails } from "@/components/public-list/hero";
import { UpdateFailedNotice, updatingHeader, useUpdateStatus } from "@/components/update-status";
import {
  errorMessage,
  removeItemWording,
  useDeleteItem,
  useDismissEventPrompt,
  useListSetup,
  useMoveItem,
  placeOf,
  useRegistry,
  useSetBoughtChoice,
  useSetFundsPosition,
  useSortIntoCategories,
  useToggleItem,
  useUndoCategorySort,
  useUnlinkEvent,
} from "@/lib/data";
import { formatDollars, formatEventDate, plural } from "@/lib/format";
import { column, PAGE_WIDTH, useColumnInset } from "@/lib/layout";
import { usePullToRefresh } from "@/lib/pull-to-refresh";
import { registryShareUrl, SITE_URL } from "@/lib/supabase";
import { fonts, radius, spacing, useTheme } from "@/lib/theme";
import { titleFontStyle } from "@/lib/title-fonts";
import { openSite } from "@/lib/web";
import type { CashFund, Gift, Item, RegistryDetail } from "@/lib/types";

/** How far the card overlaps the band's bottom edge. */
const CARD_OVERLAP = 40;

export default function RegistryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const registry = useRegistry(id);
  const pull = usePullToRefresh(registry.refetch);
  const update = useUpdateStatus(registry, pull.refreshing);
  const [categoryFilter, setCategoryFilter] = useState<string | "all">("all");
  // The header shows the list's name once the band's title has scrolled away.
  const [scrolled, setScrolled] = useState(false);
  const sortItems = useSortIntoCategories(id);
  const moveFunds = useSetFundsPosition(id);
  const listSetup = useListSetup(id);
  const undoSort = useUndoCategorySort(id);

  const { mutate: toggleItem } = useToggleItem();
  const { mutate: setBoughtChoice } = useSetBoughtChoice();
  const { mutate: removeItem } = useDeleteItem();
  const { mutate: moveItem } = useMoveItem();
  // The item whose long-press card is open (src/components/item-quick-actions.tsx).
  const [quickItem, setQuickItem] = useState<Item | null>(null);
  // The Design screen (src/components/list-designer.tsx), over this one.
  const [designing, setDesigning] = useState(false);
  // Reorder mode: the items as plain rows to drag into place.
  const [reordering, setReordering] = useState(false);
  // The actions below stay the same object, so they read the list from here.
  const latest = useRef(registry.data);
  useEffect(() => {
    latest.current = registry.data;
  });

  const actions: ItemActions = useMemo(
    () => ({
      toggleMostWanted: (item) => {
        haptic("success");
        toggleItem({ item, field: "is_essential" }, { onError: (e) => Alert.alert("Couldn't change it", errorMessage(e)) });
      },
      toggleBought: (item) => {
        haptic("success");
        toggleItem({ item, field: "is_parent_purchased" }, { onError: (e) => Alert.alert("Couldn't change it", errorMessage(e)) });
      },
      setBoughtChoice: (item, choice) => {
        haptic("success");
        setBoughtChoice({ item, choice }, { onError: (e) => Alert.alert("Couldn't change it", errorMessage(e)) });
      },
      remove: (item) => {
        // The website's edit dialog asks the same (src/components/edit-item-dialog.tsx).
        const wording = removeItemWording(item);
        Alert.alert(wording.title, wording.message, [
          { text: "Cancel", style: "cancel" },
          {
            text: wording.button,
            style: "destructive",
            onPress: () => removeItem(item, { onError: (e) => Alert.alert("Couldn't remove it", errorMessage(e)) }),
          },
        ]);
      },
      changeCategory: (item, categoryId) => {
        const detail = latest.current;
        if (!detail) return;
        haptic("success");
        // It keeps its place in the list's order.
        moveItem(
          { registryId: item.registry_id, itemId: item.id, target: placeOf(detail, item.id), categoryId },
          { onError: (e) => Alert.alert("Couldn't move it", errorMessage(e)) }
        );
      },
      markGifted: (item) => router.push({ pathname: "/registry/[id]/mark-gifted", params: { id, itemId: item.id } }),
      showQuickActions: (item) => setQuickItem(item),
    }),
    // mutate is stable, so the rows don't all redraw while a change saves.
    [id, toggleItem, setBoughtChoice, removeItem, moveItem]
  );

  const data = registry.data;
  const band = useListBand(data);
  const sections = useMemo(() => (data ? itemSections(data, categoryFilter) : []), [data, categoryFilter]);
  // One array for every row, kept while the list is unchanged, so changing
  // an item doesn't redraw them all.
  const linkedRegistries = data?.linkedRegistries;
  const linkedStores = useMemo(() => linkedRegistries?.map((r) => r.store) ?? null, [linkedRegistries]);
  const checks = useMemo(() => (data ? itemChecks(data) : new Map<string, string>()), [data]);

  if (!data) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.background }}>
        {registry.isError ? (
          <ErrorState message={errorMessage(registry.error)} onRetry={() => registry.refetch()} />
        ) : (
          <LoadingState />
        )}
      </View>
    );
  }

  const r = data.registry;
  const shareUrl = registryShareUrl(r.slug);
  const copy = copyForRegistry(r);
  const selfPurchaseButton = copy.selfPurchaseButton;
  const visibility = listVisibility(r);
  const access =
    visibility === "private"
      ? listAccess(visibility).label
      : `${listAccess(visibility).short} · ${PROFILE_AUDIENCE[profileAudience(r)].short}`;
  const addItem = () => router.push({ pathname: "/add", params: { registryId: r.id } });
  const addFund = () => router.push({ pathname: "/fund", params: { registryId: r.id } });
  const openSettings = () => router.push({ pathname: "/registry/[id]/settings", params: { id: r.id } });

  /** Puts the items with no category into the ones that fit, as the website's button does. */
  function sortIntoCategories() {
    const count = itemSections(data!, "all").find((s) => s.key === "other")?.data.length ?? 0;
    sortItems.mutate(undefined, {
      onError: (e) => Alert.alert("Couldn't sort the items", errorMessage(e)),
      onSuccess: ({ sorted, added, undo }) => {
        if (sorted === 0) {
          // The website says this in a plain toast too.
          showToast({
            icon: "info",
            message: count === 1 ? "We couldn't tell which category this item fits." : "We couldn't tell which categories these items fit.",
          });
          return;
        }
        haptic("success");
        const left = count - sorted;
        const detail = [
          added === 0 ? null : added === 1 ? "Added 1 new category." : `Added ${added} new categories.`,
          left <= 0 ? null : left === 1 ? "1 item didn't fit one." : `${left} items didn't fit one.`,
        ]
          .filter(Boolean)
          .join(" ");
        showToast({
          message: sorted === 1 ? "Sorted 1 item into a category" : `Sorted ${sorted} items into categories`,
          detail: detail || undefined,
          action: {
            label: "Undo",
            onPress: () =>
              undoSort.mutate(undo, {
                onError: (e) => Alert.alert("Couldn't undo the sort", errorMessage(e)),
                onSuccess: () => showToast({ icon: "undo", message: "Put the items back." }),
              }),
          },
        });
      },
    });
  }

  function shareRegistry() {
    if (visibility === "private") {
      Alert.alert("This list is private", `${LIST_ACCESS.private.description} To share it, change who can open it in Settings.`, [
        { text: "Not now", style: "cancel" },
        { text: "Settings", onPress: openSettings },
      ]);
      return;
    }
    Share.share(
      Platform.OS === "ios" ? { url: shareUrl, message: r.title } : { message: `${r.title}\n${shareUrl}`, title: r.title }
    )
      .then((result) => {
        // Sharing the link ticks the setup card's Share step, as copying it does on the website.
        const waiting = data?.setup?.steps.some((step) => step.id === "share" && !step.done);
        if (waiting && result.action === Share.sharedAction) listSetup.mutate({ shared: true });
      })
      .catch(() => {});
  }

  function shareItem(item: Item) {
    const url = `${SITE_URL}${itemSharePath(r.slug, item.id)}`;
    const message = itemShareMessage(item.title, r.title);
    Share.share(Platform.OS === "ios" ? { url, message } : { message: `${message}\n${url}`, title: item.title }).catch(() => {});
  }

  // What each step of "Finish setting up" opens (@shared/list-setup).
  const boughtItemId = data.setup?.boughtItemId;
  const setupActions: Partial<Record<SetupStepId, () => void>> = {
    item: addItem,
    bought: boughtItemId
      ? () => router.push({ pathname: "/item/[id]", params: { id: boughtItemId, registryId: r.id } })
      : undefined,
    payments: openSettings,
    share: shareRegistry,
  };

  // The tools that don't need a row on the card live here.
  const moreChoices: HeaderMenuChoice[] = [
    // Who can open the list, which the website's Share panel shows. Opens Settings.
    { label: access, icon: visibility === "private" ? "lock" : visibility === "public" ? "public" : "link", onPress: openSettings },
    { label: "Preview", icon: "eye", onPress: () => openSite(`/r/${r.slug}`) },
    { label: "Add a gift fund", icon: "fund", onPress: addFund },
    // Once the card's "Planning a party?" is dismissed, or the list has an
    // event, planning one is here.
    ...(data.canPlanEvents && (data.eventPromptDismissed || data.linkedEvents.length > 0)
      ? [
          {
            label: "Plan an event",
            icon: "calendar" as const,
            onPress: () => router.push({ pathname: "/new", params: { registryId: r.id } }),
          },
        ]
      : []),
    { label: "Gift activity", icon: "gift", onPress: () => router.push({ pathname: "/registry/[id]/gifts", params: { id: r.id } }) },
    {
      label: "Suggestions Inbox",
      icon: "inbox",
      onPress: () => router.push({ pathname: "/registry/[id]/suggestions", params: { id: r.id } }),
    },
    ...(data.perkRows.length > 0
      ? [
          {
            label: "Store perks",
            icon: "tag" as const,
            onPress: () => router.push({ pathname: "/registry/[id]/perks", params: { id: r.id } }),
          },
        ]
      : []),
    { label: "Design", icon: "palette", onPress: () => setDesigning(true) },
    ...(data.items.length > 1 ? [{ label: "Reorder items", icon: "list" as const, onPress: () => setReordering(true) }] : []),
    { label: "Settings", icon: "settings", onPress: openSettings },
  ];

  // Gift funds go above the items or after them, as on the website and the guests' page.
  const fundsAt = fundsPosition(r.settings);
  const funds =
    categoryFilter === "all" && data.funds.length > 0 ? (
      <FundsSection
        detail={data}
        onAdd={addFund}
        position={fundsAt}
        onMove={() =>
          moveFunds.mutate(fundsAt === "top" ? "bottom" : "top", {
            onError: (e) => Alert.alert("Couldn't move the funds", errorMessage(e)),
          })
        }
      />
    ) : null;

  const header = (
    <>
      <ListHeader
        detail={data}
        categoryFilter={categoryFilter}
        onCategory={setCategoryFilter}
        band={band!}
        bandTop={insets.top}
        setupActions={setupActions}
        notice={
          update === "failed" ? (
            <UpdateFailedNotice title="Couldn't update this list" onRetry={() => registry.refetch()} />
          ) : null
        }
      />
      {fundsAt === "top" ? funds : null}
    </>
  );

  // On iPhone the list starts under the header, so at rest it's scrolled to
  // about minus the header's height. Android's starts at 0. The title has
  // gone by about 120 points down the band.
  const restOffset = Platform.OS === "ios" ? -(insets.top + 44) : 0;
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const next = e.nativeEvent.contentOffset.y - restOffset > 120;
    if (next !== scrolled) setScrolled(next);
  };

  if (reordering) {
    return (
      <>
        <Stack.Screen
          options={{
            title: "Reorder items",
            headerStyle: { backgroundColor: theme.background },
            headerRight: () => <Button title="Done" size="small" onPress={() => setReordering(false)} />,
          }}
        />
        <ItemReorderList
          items={data.items}
          categories={data.categories}
          bottomInset={spacing.xxl + insets.bottom}
          header={
            <Text variant="footnote" tone="secondary" style={[column(), { paddingTop: spacing.lg }]}>
              Hold an item, then drag it. Guests see this order too.
            </Text>
          }
          onMove={(move) =>
            moveItem({ registryId: r.id, ...move }, { onError: (e) => Alert.alert("That move didn't save", errorMessage(e)) })
          }
        />
      </>
    );
  }

  return (
    <>
      <Stack.Screen
        options={{
          title: scrolled ? r.title : "",
          // The title spot is empty at the top of the list, so the reload says so there.
          ...updatingHeader(update, scrolled || !band?.bar ? theme.textSecondary : band.bar.ink),
          // At the top, the header takes the band's colour, so the band
          // starts at the top of the screen. Over a scene or a photo it
          // keeps the app's own.
          headerStyle: { backgroundColor: scrolled ? theme.background : (band?.bar?.bg ?? theme.background) },
          headerRight: () => (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
              <IconButton icon="share" accessibilityLabel="Share registry link" onPress={shareRegistry} />
              {data.reservationsHidden ? <HiddenGiftsButton detail={data} onSettings={openSettings} /> : null}
              <HeaderMenu accessibilityLabel="More" title={r.title} choices={moreChoices} />
            </View>
          ),
        }}
      />
      <View style={{ flex: 1, backgroundColor: theme.background }}>
        <SectionList
          sections={sections}
          keyExtractor={(item) => item.id}
          contentInsetAdjustmentBehavior="automatic"
          style={{ backgroundColor: theme.background }}
          contentContainerStyle={{ paddingBottom: 120 + insets.bottom }}
          refreshControl={<RefreshControl {...pull} tintColor={theme.tint} />}
          onScroll={onScroll}
          scrollEventThrottle={32}
          ListHeaderComponent={header}
          stickySectionHeadersEnabled={false}
          renderSectionHeader={({ section }) => (
            <View
              style={[
                styles.sectionHeader,
                { backgroundColor: theme.background },
                section.key === "other" && { alignItems: "center" },
              ]}
            >
              <Text variant="headline" style={{ fontFamily: fonts.displayMedium }}>
                {section.title}
              </Text>
              {section.key === "other" ? (
                <Button
                  title="Sort into categories"
                  size="small"
                  variant="secondary"
                  loading={sortItems.isPending}
                  onPress={sortIntoCategories}
                />
              ) : (
                <Text variant="footnote" tone="tertiary">
                  {section.data.length}
                </Text>
              )}
            </View>
          )}
          renderItem={({ item, index, section }) => (
            <GroupRow first={index === 0} last={index === section.data.length - 1}>
              <ItemRow
                item={item}
                actions={actions}
                linkedStores={linkedStores}
                selfPurchaseButton={selfPurchaseButton}
                selfPurchasedOwnerTag={copy.selfPurchasedOwnerTag}
                check={checks.get(item.id)}
                categoryName={section.key === "other" ? null : section.title}
              />
            </GroupRow>
          )}
          ListFooterComponent={fundsAt === "bottom" && funds ? funds : undefined}
          ListEmptyComponent={
            data.items.length === 0 && data.funds.length === 0 ? (
              <EmptyState
                icon="bag"
                title="No items yet"
                action={
                  data.showChecklist ? (
                    <View style={{ width: "100%", maxWidth: 320 }}>
                      <Button
                        title="Browse checklist"
                        icon="checklist"
                        variant="secondary"
                        onPress={() => router.push({ pathname: "/registry/[id]/checklist", params: { id: r.id } })}
                      />
                    </View>
                  ) : undefined
                }
              />
            ) : data.items.length === 0 ? undefined : (
              <EmptyState icon="bag" title="Nothing in this category" />
            )
          }
        />
        {/* Always in reach of the thumb, as on the guest page's mock-up. */}
        <View pointerEvents="box-none" style={[styles.fabWrap, { bottom: Math.max(insets.bottom, spacing.lg) + spacing.sm }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Add an item"
            onPress={() => {
              haptic();
              addItem();
            }}
            style={({ pressed }) => [
              styles.fab,
              { backgroundColor: theme.tint, opacity: pressed ? 0.85 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] },
            ]}
          >
            <Icon name="add" size={18} color={theme.onTint} weight="bold" />
            <Text variant="callout" style={{ color: theme.onTint, fontWeight: "600" }}>
              Add item
            </Text>
          </Pressable>
        </View>
      </View>
      <ItemQuickActions
        item={quickItem}
        onClose={() => setQuickItem(null)}
        actions={actions}
        categories={data.categories}
        selfPurchaseButton={selfPurchaseButton}
        selfPurchasedOwnerTag={copy.selfPurchasedOwnerTag}
        onOpen={(item) => router.push({ pathname: "/item/[id]", params: { id: item.id, registryId: item.registry_id } })}
        // Items get their own links only while the list's link opens for others (@shared/item-share).
        onShare={canShareItems(visibility) ? shareItem : undefined}
      />
      {/* Made anew each time, so it starts from what's saved. */}
      {designing ? <ListDesigner detail={data} onClose={() => setDesigning(false)} /> : null}
    </>
  );
}

function itemSections(detail: RegistryDetail, filter: string | "all") {
  const byCategory = new Map<string | null, Item[]>();
  for (const item of detail.items) {
    const key = detail.categories.some((c) => c.id === item.category_id) ? item.category_id : null;
    byCategory.set(key, [...(byCategory.get(key) ?? []), item]);
  }
  const sections = detail.categories
    .filter((c) => byCategory.has(c.id))
    .map((c) => ({ key: c.id, title: c.name, data: byCategory.get(c.id)! }));
  const other = byCategory.get(null);
  if (other) sections.push({ key: "other", title: "Other", data: other });
  return filter === "all" ? sections : sections.filter((s) => s.key === filter);
}

/**
 * The tag each item gets when the "Items to check" screen has something to
 * say about it. Plain links matter most, since gifts bought through them
 * don't count toward the store registry.
 */
function itemChecks(detail: RegistryDetail) {
  const checks = new Map<string, string>();
  for (const review of detail.detailReview) checks.set(review.itemId, "New details to check");
  for (const item of detail.missingDetails) checks.set(item.id, "No photo or price");
  for (const group of detail.plainLinkGroups) {
    const store = getStore(group.storeId);
    for (const item of group.items) checks.set(item.id, `Plain ${store.name} link`);
  }
  return checks;
}

/** One row of a rounded group, with a hairline between rows. */
function GroupRow({ first, last, children }: { first: boolean; last: boolean; children: ReactNode }) {
  const theme = useTheme();
  return (
    <View style={column()}>
      <View
        style={[
          { backgroundColor: theme.surface, borderColor: theme.border },
          styles.groupRow,
          first && styles.groupFirst,
          last && styles.groupLast,
        ]}
      >
        {children}
        {last ? null : <Divider inset={92} />}
      </View>
    </View>
  );
}

function ListHeader({
  detail,
  band,
  categoryFilter,
  onCategory,
  bandTop,
  setupActions,
  notice,
}: {
  detail: RegistryDetail;
  /** How the band looks (useListBand). */
  band: ListBand;
  categoryFilter: string;
  onCategory: (id: string) => void;
  /** How far the band reaches up behind the header and status bar. */
  bandTop: number;
  /** What each step of "Finish setting up" opens. */
  setupActions: Partial<Record<SetupStepId, () => void>>;
  /** Shown under the card, such as when the list couldn't be updated. */
  notice?: ReactNode;
}) {
  const theme = useTheme();
  const r = detail.registry;
  const copy = copyForRegistry(r);
  const usedCategories = detail.categories.filter((c) => detail.items.some((i) => i.category_id === c.id));
  const itemCount = detail.items.length;
  const setup = useListSetup(r.id);

  return (
    <View style={{ paddingBottom: spacing.sm }}>
      <Band bleed={bandTop + 200} bar={band.bar} fill={band.fill}>
        {/* A picture starts under the screen's header, so the words need more room above them. */}
        <View style={[styles.bandInner, !band.bar && styles.onPicture]}>
          {r.photo_url && band.photoInCircle ? (
            <Image
              source={{ uri: r.photo_url }}
              style={[styles.photo, { borderColor: theme.surface }]}
              contentFit="cover"
              transition={150}
              cachePolicy="memory-disk"
              accessibilityIgnoresInvertColors
            />
          ) : null}
          <Text variant="caption" style={[styles.eyebrow, band.words.label]}>
            {`${listKindLabel(r.registry_type ?? "baby", r.event_type)} · ${plural(itemCount, "item")}`.toUpperCase()}
          </Text>
          <Text variant="display" numberOfLines={3} style={[{ textAlign: "center" }, band.words.title, titleFontStyle(band.font)]}>
            {r.title}
          </Text>
          <View style={styles.pills}>
            {r.event_date ? (
              <Pill label={`${copy.eventDateLabel}: ${formatEventDate(r.event_date)}`} tone="tint" icon="calendar" />
            ) : null}
            {detail.role === "manager" ? <Pill label="Manager" icon="people" /> : null}
          </View>
        </View>
      </Band>

      {/* The band stays full width. Everything under it keeps to a column in
          the middle of a wide screen. */}
      <View style={[column(), { marginTop: -CARD_OVERLAP }]}>
        <SummaryCard detail={detail} />
        {notice ? <View style={{ paddingTop: spacing.md }}>{notice}</View> : null}
      </View>

      {detail.setup ? (
        <View style={[column(), { marginTop: spacing.lg }]}>
          <ListSetupCard
            steps={detail.setup.steps}
            actions={setupActions}
            onDismiss={() =>
              setup.mutate({ dismissed: true }, { onError: (e) => Alert.alert("Couldn't hide it", errorMessage(e)) })
            }
          />
        </View>
      ) : null}

      {/* The gift check-in (@shared/gift-checkin): only the owner is asked. */}
      {detail.reservationsHidden && detail.role === "owner" ? (
        <View style={column()}>
          <View style={{ marginTop: spacing.lg }}>
            <GiftCheckInCard
              registryId={detail.registry.id}
              due={detail.giftCheckInDue === true}
              items={detail.items}
              revealedCount={detail.revealedCount ?? 0}
              onMarkGifted={(item) =>
                router.push({
                  pathname: "/registry/[id]/mark-gifted",
                  params: { id: detail.registry.id, itemId: item.id, tidy: "1" },
                })
              }
              onOpenGifts={() => router.push({ pathname: "/registry/[id]/gifts", params: { id: detail.registry.id } })}
            />
          </View>
        </View>
      ) : null}

      {detail.elfsterSync ? (
        <View style={[column(), { marginTop: spacing.lg }]}>
          <ElfsterSyncRow registryId={r.id} sync={detail.elfsterSync} />
        </View>
      ) : null}

      {usedCategories.length > 1 ? (
        <View style={{ paddingTop: spacing.lg }}>
          <CategoryChips categories={usedCategories} selected={categoryFilter} onSelect={onCategory} />
        </View>
      ) : null}
    </View>
  );
}

/** The categories that have items, in a row that scrolls sideways. */
function CategoryChips({
  categories,
  selected,
  onSelect,
}: {
  categories: { id: string; name: string }[];
  selected: string;
  onSelect: (id: string) => void;
}) {
  // Scrolls from edge to edge, starting in line with the column.
  const inset = useColumnInset();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={CHIP_ROW.style}
      contentContainerStyle={[CHIP_ROW.contentContainerStyle, { paddingHorizontal: inset }]}
    >
      <Chip label="All" selected={selected === "all"} onPress={() => onSelect("all")} />
      {categories.map((c) => (
        <Chip key={c.id} label={c.name} selected={selected === c.id} onPress={() => onSelect(c.id)} />
      ))}
    </ScrollView>
  );
}

interface ListBand {
  /** The colors for the screen's header above the band, or null for the app's own, over a scene or a photo. */
  bar: { bg: string; ink: string } | null;
  /** The color, the pattern or the picture, which fills the band. */
  fill: ReactNode;
  words: ListWords;
  /** The title's font. */
  font: string | undefined;
  photoInCircle: boolean;
}

/** The band in the list's design, or in its header when nobody picked a design. Null until the list loads. */
function useListBand(detail: RegistryDetail | undefined): ListBand | null {
  const settings = detail?.registry.settings;
  const photoUrl = detail?.registry.photo_url ?? null;
  const design = useMemo(() => listDesign(settings), [settings]);
  const header = useMemo(() => listHeader(headerChoice(settings)), [settings]);
  const tones = useBandTones(header, photoUrl);
  const { dark } = useTheme();
  const designed = useDesignedBand(design ?? designFromHeader(header), photoUrl);
  if (!detail) return null;
  if (design) return { ...designed, font: design.font, photoInCircle: photoPlacement(design.design, photoUrl) === "frame" };
  return {
    bar: dark ? header.color.dark : header.color.light,
    fill: <ListBandFill header={header} photoUrl={photoUrl} />,
    words: { label: { color: tones.ink }, title: { color: tones.title }, secondary: { color: tones.secondary } },
    font: header.font,
    photoInCircle: !hasCoverPhoto(header, photoUrl),
  };
}

/**
 * The band across the top. It reaches up by `bleed` behind the header and
 * past the top when pulled down, so no strip of another colour shows above it.
 */
function Band({ bleed, bar, fill, children }: { bleed: number; bar: ListBand["bar"]; fill: ReactNode; children: ReactNode }) {
  const theme = useTheme();
  const color = bar?.bg ?? theme.background;
  return (
    <View style={{ backgroundColor: color, paddingBottom: CARD_OVERLAP + spacing.lg }}>
      <View style={{ position: "absolute", left: 0, right: 0, top: -bleed, height: bleed, backgroundColor: color }} />
      <View style={[StyleSheet.absoluteFill, { overflow: "hidden" }]}>{fill}</View>
      {children}
    </View>
  );
}

/**
 * A grayed gift with a line through it, in the header beside Share, shown
 * when the owner hides what's been reserved from themselves. A tap explains
 * it in the gifts screen's words and offers Settings, and Gift activity once
 * a gift has been revealed (until then that screen has nothing to show). The
 * website's band has the same icon (src/components/owner-list-top.tsx).
 */
function HiddenGiftsButton({ detail, onSettings }: { detail: RegistryDetail; onSettings: () => void }) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const text = reservationsHiddenText({
    revealedCount: detail.revealedCount,
    next: detail.nextReveal,
    turnedOnByExchange: detail.turnedOnByExchange,
    turnedOnByEvent: detail.turnedOnByEvent,
    level: detail.giftVisibility,
  });
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Gifts hidden from you"
        accessibilityHint="Explains what's hidden"
        hitSlop={10}
        onPress={() => {
          haptic();
          setOpen(true);
        }}
        style={({ pressed }) => ({ padding: 6, opacity: pressed ? 0.5 : 1 })}
      >
        {/* Neither SF Symbols nor Material has a crossed-out gift, so a line goes over it. */}
        <View style={styles.giftOff}>
          <Icon name="gift" size={20} color={theme.textTertiary} />
          <View style={[styles.giftOffLine, { backgroundColor: theme.textTertiary }]} />
        </View>
      </Pressable>
      <ChoiceSheet
        visible={open}
        onClose={() => setOpen(false)}
        title={text.title}
        // Not text.revealed: it says "shown below", which is only true on the
        // gifts screen. Here the summary card's Gift activity row counts them,
        // as on the website.
        message={[text.next, text.why].filter(Boolean).join("\n\n")}
        cancelLabel="Close"
        choices={[
          ...((detail.revealedCount ?? 0) > 0
            ? [
                {
                  key: "gifts",
                  label: "Gift activity",
                  onPress: () => router.push({ pathname: "/registry/[id]/gifts", params: { id: detail.registry.id } }),
                },
              ]
            : []),
          { key: "settings", label: "Settings", onPress: onSettings },
        ]}
      />
    </>
  );
}

/**
 * The card under the band: how much has been gifted, then one row for each
 * thing that needs the owner. A row shows only when it has something to say.
 */
function SummaryCard({ detail }: { detail: RegistryDetail }) {
  const theme = useTheme();
  const r = detail.registry;
  const boughtLabel = copyForRegistry(r).selfPurchasedProgress;
  const id = r.id;
  const dismiss = useDismissEventPrompt(id);
  const unlink = useUnlinkEvent(id);
  // The menu for a linked event someone else hosts: open it or unlink it.
  const [eventMenu, setEventMenu] = useState<{ event: RegistryDetail["linkedEvents"][number]; when: string | null; open: () => void } | null>(
    null
  );
  // An item the owner bought counts as gifted only once guests cover it or the
  // owner marks it as gifted, as on the website (@shared/gifts).
  const progress = listProgress(detail.items, (i) => coveredQuantity(i.purchases));
  const { gifted, total } = progress;
  const completion = total > 0 ? gifted / total : 0;
  const reviewCount = detail.detailReview.length;
  const linkCount = detail.linkReview.length;
  const missingCount = detail.missingDetails.length;
  const plainCount = detail.plainLinkGroups.reduce((sum, g) => sum + g.items.length, 0);
  const checkCount = reviewCount + linkCount + missingCount + plainCount;

  const rows: RowProps[] = [];
  const openGifts = () => router.push({ pathname: "/registry/[id]/gifts", params: { id } });

  if (detail.reservationsHidden) {
    // The band's eye icon says gifts are hidden. A row only shows when an
    // event has passed and its gifts are shown, for thank-you notes.
    if (detail.revealedCount) {
      rows.push({ key: "gifts", icon: "gift", label: "Gift activity", detail: `${detail.revealedCount} revealed`, onPress: openGifts });
    }
  } else if (detail.gifts.length > 0) {
    rows.push({ key: "gifts", icon: "gift", label: "Gift activity", detail: plural(detail.gifts.length, "gift"), onPress: openGifts });
  }

  // Each event the list is on gets a bar across the top of the card, in the
  // invitation's color, pattern and icon, as on the website.
  const events = detail.linkedEvents.map((event) => {
    const hosted = event.canManage;
    const when = event.event_date ? formatShortEventDate(event.event_date) : eventTypeLabel(event.event_type);
    // A guest opens the invitation on their own link, so it shows their RSVP.
    // Older servers send no guestToken, and those open the plain link.
    const guestLink = event.guestToken ? `?g=${encodeURIComponent(event.guestToken)}` : "";
    const open = () =>
      hosted
        ? router.push({ pathname: "/events/[eventId]", params: { eventId: event.id } })
        : openSite(`/e/${event.slug}${guestLink}`);
    return {
      event,
      when,
      onPress:
        hosted || event.guestList
          ? open
          : // Someone else's event: the old banner's Unlink button lives here now.
            () => setEventMenu({ event, when, open }),
    };
  });
  if (detail.linkedEvents.length === 0 && detail.canPlanEvents && !detail.eventPromptDismissed) {
    rows.push({
      key: "plan",
      icon: "party",
      label: "Planning a party?",
      detail: "Plan an event",
      onPress: () => router.push({ pathname: "/new", params: { registryId: id } }),
      onDismiss: () => dismiss.mutate(undefined, { onError: (e) => Alert.alert("Couldn't dismiss it", errorMessage(e)) }),
    });
  }

  if (detail.showChecklist) {
    rows.push({
      key: "checklist",
      icon: "checklist",
      label: "Checklist",
      detail: `${detail.checklistProgress.matched} of ${detail.checklistProgress.total} added`,
      onPress: () => router.push({ pathname: "/registry/[id]/checklist", params: { id } }),
    });
  }
  if (detail.pendingSuggestions > 0) {
    rows.push({
      key: "suggestions",
      icon: "inbox",
      label: detail.pendingSuggestions === 1 ? "1 suggestion from a guest" : `${detail.pendingSuggestions} suggestions from guests`,
      badge: detail.pendingSuggestions,
      onPress: () => router.push({ pathname: "/registry/[id]/suggestions", params: { id } }),
    });
  }
  if (detail.readyPerkCount > 0) {
    rows.push({
      key: "perks",
      icon: "tag",
      label: "Store perks ready",
      badge: detail.readyPerkCount,
      onPress: () => router.push({ pathname: "/registry/[id]/perks", params: { id } }),
    });
  }
  if (checkCount > 0) {
    rows.push({
      key: "check",
      icon: "sparkles",
      label: checkLabel(reviewCount, linkCount, missingCount, plainCount),
      onPress: () => router.push({ pathname: "/registry/[id]/check", params: { id } }),
    });
  }

  // Hidden gifts make the count wrong, so the guest page's progress line
  // only shows when the owner can see what's been gifted.
  // At "What's been gifted", the owner sees what's taken, so the progress shows.
  const showProgress = total > 0 && (!detail.reservationsHidden || detail.giftVisibility === "gifted");
  // What guests see at the top of the list shows here too: the owner's note,
  // and the person's sizes and likes as far as this viewer may see them.
  const note = r.description?.trim();
  const about = detail.giftProfile && hasGiftProfileDetails(detail.giftProfile) ? detail.giftProfile : null;
  if (!note && !about && !showProgress && rows.length === 0 && events.length === 0)
    return <View style={{ height: 0, marginTop: -CARD_OVERLAP }} />;

  return (
    <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
      {events.map(({ event, when, onPress }, index) => (
        <View key={event.id}>
          {index > 0 ? <Divider /> : null}
          <EventBar event={event} when={when} onPress={onPress} />
        </View>
      ))}
      {events.length > 0 && (note || showProgress || about || rows.length > 0) ? <Divider /> : null}
      {note ? (
        <View style={styles.progress}>
          <Text variant="caption" tone="tertiary">
            {detail.noteFrom ? `A note from ${detail.noteFrom}` : "A note"}
          </Text>
          <Text variant="subhead">{note}</Text>
        </View>
      ) : null}
      {note && showProgress ? <Divider /> : null}
      {showProgress ? (
        <View style={styles.progress}>
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
            <Text variant="footnote" tone="secondary" style={{ fontWeight: "600" }}>
              {gifted} of {total} items gifted
            </Text>
            <Text variant="footnote" tone="tertiary" style={{ fontVariant: ["tabular-nums"] }}>
              {Math.round(completion * 100)}%
            </Text>
          </View>
          <ListProgressBar progress={progress} boughtLabel={boughtLabel} />
          <ListProgressKey progress={progress} boughtLabel={boughtLabel} />
        </View>
      ) : null}
      {about ? (
        <>
          {note || showProgress ? <Divider /> : null}
          <View style={styles.progress}>
            <GiftProfileDetails profile={about} name={detail.giftProfileName} showBirthday />
          </View>
        </>
      ) : null}
      {rows.map(({ key, ...row }, index) => (
        <View key={key}>
          {index > 0 || showProgress || note || about ? <Divider /> : null}
          <SummaryRow {...row} />
        </View>
      ))}
      <ChoiceSheet
        visible={eventMenu !== null}
        onClose={() => setEventMenu(null)}
        title={eventMenu?.event.title ?? ""}
        message={`${eventMenu?.when ? `${eventMenu.when} · ` : ""}Hosted by someone else`}
        cancelLabel="Close"
        choices={
          eventMenu
            ? [
                { key: "open", label: "Open invitation", onPress: eventMenu.open },
                {
                  key: "unlink",
                  label: "Unlink from this list",
                  destructive: true,
                  // Taking the list off the invitation still asks first.
                  onPress: () => {
                    const event = eventMenu.event;
                    Alert.alert(`Unlink “${event.title}”?`, "This list won't show on the event's invitation anymore.", [
                      { text: "Keep it", style: "cancel" },
                      {
                        text: "Unlink",
                        style: "destructive",
                        onPress: () =>
                          unlink.mutate(event.id, {
                            onError: (e) => Alert.alert("Couldn't unlink it", errorMessage(e)),
                            onSuccess: () => showToast("Unlinked"),
                          }),
                      },
                    ]);
                  },
                },
              ]
            : []
        }
      />
    </View>
  );
}

/**
 * An event the list is on, as a bar in the invitation's color, pattern and
 * icon, as the website's list page draws it (EventBar in
 * src/components/owner-list-top.tsx).
 */
function EventBar({ event, when, onPress }: { event: RegistryDetail["linkedEvents"][number]; when: string; onPress: () => void }) {
  const theme = useTheme();
  const colors = useInvitationColors(event.theme_color, event.event_type);
  // Older servers send no icon: the occasion's. A host who chose none gets a calendar.
  const iconId = event.icon === undefined ? defaultEventIcon(event.event_type) : event.icon;
  // Says how the list and the event are linked, as on the website.
  const caption = event.guestList ? "Your wishlist for" : "On the invitation for";
  const who = event.canManage || event.guestList ? null : "hosted by someone else";
  const detail = [when, who].filter(Boolean).join(" · ");
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${caption} ${event.title}, ${detail}`}
      onPress={() => {
        haptic();
        onPress();
      }}
      style={({ pressed }) => [styles.eventBar, { backgroundColor: colors.fill, opacity: pressed ? 0.85 : 1 }]}
    >
      {/* White over the color, as on the invitation's band. */}
      <View style={[StyleSheet.absoluteFill, { opacity: theme.dark ? 0.1 : 0.7 }]} pointerEvents="none">
        <BandPattern patternId={eventPattern(event.header_pattern).id} color="#FFFFFF" />
      </View>
      <View style={[styles.eventBarIcon, { backgroundColor: theme.surface }]}>
        <Icon name={iconId ? eventIconName(iconId) : "calendar"} size={18} color={colors.ink} />
      </View>
      <View style={{ flex: 1 }}>
        <Text variant="caption" tone="secondary" numberOfLines={1}>
          {caption}
        </Text>
        <Text variant="headline" numberOfLines={2}>
          {event.title}
        </Text>
        <Text variant="caption" tone="secondary" numberOfLines={1}>
          {detail}
        </Text>
      </View>
      <View style={[styles.eventBarChevron, { backgroundColor: theme.surface }]}>
        <Icon name="chevronRight" size={14} color={theme.text} />
      </View>
    </Pressable>
  );
}

/** "Filled in details for 2 items", or "3 items to check" when there's more than one kind. */
function checkLabel(review: number, links: number, missing: number, plain: number) {
  const kinds = [review, links, missing, plain].filter((n) => n > 0).length;
  if (kinds > 1) return `${review + links + missing + plain} items to check`;
  if (links > 0) return links === 1 ? "1 item has a new registry link" : `${links} items have new registry links`;
  if (review > 0) return review === 1 ? "Check 1 item's new details" : `Check ${review} items' new details`;
  if (missing > 0) return missing === 1 ? "1 item has no photo or price" : `${missing} items have no photo or price`;
  return plain === 1 ? "1 item has a plain store link" : `${plain} items have plain store links`;
}

interface RowProps {
  key: string;
  icon: IconName;
  /** A small line above the label that says what it is, such as "On the invitation for". */
  caption?: string;
  label: string;
  detail?: string;
  badge?: number;
  onPress: () => void;
  /** Shows an × that hides the row for good. */
  onDismiss?: () => void;
}

function SummaryRow({ icon, caption, label, detail, badge, onPress, onDismiss }: Omit<RowProps, "key">) {
  const theme = useTheme();
  const line = (
    <Text variant="subhead" numberOfLines={1} style={{ flex: 1 }}>
      {label}
      {detail ? <Text variant="subhead" tone="tertiary">{` · ${detail}`}</Text> : null}
    </Text>
  );
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${caption ? `${caption} ` : ""}${label}${detail ? `, ${detail}` : ""}${badge ? `, ${badge} new` : ""}`}
      onPress={() => {
        haptic();
        onPress();
      }}
      style={({ pressed }) => [styles.row, { backgroundColor: pressed ? theme.surfaceAlt : "transparent" }]}
    >
      <View style={[styles.rowIcon, { backgroundColor: theme.surfaceAlt }]}>
        <Icon name={icon} size={15} color={theme.textSecondary} />
      </View>
      {caption ? (
        <View style={{ flex: 1, paddingVertical: spacing.sm }}>
          <Text variant="caption" tone="tertiary" numberOfLines={1}>
            {caption}
          </Text>
          {line}
        </View>
      ) : (
        line
      )}
      {badge ? (
        <View style={[styles.badge, { backgroundColor: theme.tint }]}>
          <Text variant="caption" style={{ color: theme.onTint, fontWeight: "700" }}>
            {badge}
          </Text>
        </View>
      ) : null}
      {onDismiss ? (
        <IconButton icon="close" accessibilityLabel={`Hide “${label}”`} onPress={onDismiss} />
      ) : (
        <Icon name="chevronRight" size={14} color={theme.textTertiary} />
      )}
    </Pressable>
  );
}

/** Gift funds, above the items or after them, where the guest page shows them too. */
function FundsSection({
  detail,
  onAdd,
  position,
  onMove,
}: {
  detail: RegistryDetail;
  onAdd: () => void;
  position: FundsPosition;
  onMove: () => void;
}) {
  return (
    <View>
      <View style={[styles.sectionHeader, { alignItems: "center" }]}>
        <Text variant="headline" style={{ fontFamily: fonts.displayMedium }}>
          Gift funds
        </Text>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs }}>
          <Button title="Add" icon="add" size="small" variant="ghost" onPress={onAdd} />
          <HeaderMenu
            size="small"
            accessibilityLabel="Gift fund options"
            title="Gift funds"
            choices={[
              position === "top"
                ? { label: "Move after the items", icon: "arrowDown", onPress: onMove }
                : { label: "Move above the items", icon: "arrowUp", onPress: onMove },
            ]}
          />
        </View>
      </View>
      {detail.funds.map((fund, index) => (
        <GroupRow key={fund.id} first={index === 0} last={index === detail.funds.length - 1}>
          <FundRow fund={fund} gifts={detail.gifts.filter((g) => g.cash_fund_id === fund.id)} />
        </GroupRow>
      ))}
    </View>
  );
}

/** A gift fund, as the website's fund card shows it (src/components/cash-fund-card.tsx). Tap to edit. */
function FundRow({ fund, gifts }: { fund: CashFund; gifts: Gift[] }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint="Opens the fund to edit it"
      onPress={() => router.push({ pathname: "/fund", params: { registryId: fund.registry_id, fundId: fund.id } })}
      style={({ pressed }) => [styles.fundRow, { backgroundColor: pressed ? theme.surfaceAlt : theme.surface }]}
    >
      <View style={[styles.fundIcon, { backgroundColor: theme.successSoft }]}>
        <Icon name="fund" size={24} color={theme.success} />
      </View>
      <View style={{ flex: 1, gap: 4 }}>
        <Text variant="subhead" numberOfLines={2} style={{ fontWeight: "500" }}>
          {fund.title}
        </Text>
        {fund.goal_amount ? (
          <>
            <Text variant="footnote">
              {formatDollars(fund.current_amount)} raised of {formatDollars(fund.goal_amount)}
            </Text>
            <ProgressBar value={fund.current_amount / fund.goal_amount} color={theme.success} />
          </>
        ) : fund.current_amount > 0 ? (
          <Text variant="footnote">{formatDollars(fund.current_amount)} raised</Text>
        ) : fund.description ? (
          <Text variant="footnote" tone="tertiary" numberOfLines={2}>
            {fund.description}
          </Text>
        ) : null}
        {/* Counted as the website's fund card counts them. */}
        {gifts.length > 0 ? (
          <View style={{ flexDirection: "row" }}>
            <Pill
              tone="success"
              label={`${gifts[0].buyer_name}${gifts.length > 1 ? ` + ${gifts.length - 1} other${gifts.length > 2 ? "s" : ""}` : ""} contributed`}
            />
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bandInner: {
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.sm,
  },
  onPicture: { paddingTop: spacing.xxl, paddingBottom: spacing.lg },
  photo: { width: 72, height: 72, borderRadius: 36, borderWidth: 3, marginBottom: 2 },
  eyebrow: { fontWeight: "600", letterSpacing: 0.9, fontSize: 11 },
  pills: { flexDirection: "row", gap: 6, flexWrap: "wrap", justifyContent: "center" },
  giftOff: { width: 22, height: 22, alignItems: "center", justifyContent: "center" },
  giftOffLine: { position: "absolute", width: 26, height: 2, borderRadius: 1, transform: [{ rotate: "45deg" }] },
  card: {
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: "hidden",
    shadowColor: "#231B18",
    shadowOpacity: 0.07,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 2,
  },
  progress: { paddingHorizontal: spacing.lg, paddingVertical: spacing.md, gap: spacing.sm },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingLeft: spacing.lg, paddingRight: spacing.md, minHeight: 48 },
  rowIcon: { width: 28, height: 28, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  eventBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingLeft: spacing.lg,
    paddingRight: spacing.md,
    paddingVertical: spacing.md,
    overflow: "hidden",
  },
  eventBarIcon: { width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  eventBarChevron: { width: 32, height: 32, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  badge: { minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, alignItems: "center", justifyContent: "center" },
  sectionHeader: {
    ...column(PAGE_WIDTH, false),
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    paddingHorizontal: spacing.lg + 4,
    paddingTop: spacing.xl,
    paddingBottom: spacing.sm,
  },
  groupRow: { borderLeftWidth: StyleSheet.hairlineWidth, borderRightWidth: StyleSheet.hairlineWidth, overflow: "hidden" },
  groupFirst: { borderTopWidth: StyleSheet.hairlineWidth, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg },
  groupLast: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomLeftRadius: radius.lg, borderBottomRightRadius: radius.lg },
  fundRow: { flexDirection: "row", gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.md, alignItems: "center" },
  fundIcon: { width: 64, height: 64, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  fabWrap: { position: "absolute", left: 0, right: 0, alignItems: "center" },
  fab: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: 22,
    height: 50,
    borderRadius: 25,
    shadowColor: "#004659",
    shadowOpacity: 0.35,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },
});
