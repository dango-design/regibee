// Someone else's list, as a guest sees it: the website's /r/<slug> page
// (src/app/r/[slug]/page.tsx), from the same loader (loadPublicList in
// src/lib/public-list-page.ts), as a phone screen. Guests reserve an item or
// mark it bought here, and say they bought it or release it later.
//
// `event` and `g` are set when the list was opened from a gift link on the
// guest's invitation (/e/<event>/gifts?g=<token>&to=<list>). They go with the
// loader and the reserve action, so the gift is matched to the guest's RSVP,
// the way the website's event guest cookie does it.
//
// Gift funds, covering an item the owners bought, starting a group gift and
// suggesting an item each open their own sheet, with the website's server
// actions. A new group gift's page still opens in the web view.
//
// It sits in the root stack, at the website's own path, so back returns to
// whatever opened it. It works signed out and in the demo too, as the
// website's page does for a visitor with no account: the loader and the gift
// actions are guest calls (src/lib/api.ts), and the gifts are kept under the
// phone's own key (src/lib/my-gifts.ts).

import { router, Stack, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { Platform, Pressable, RefreshControl, Share, View } from "react-native";

import { eventTypeLabel, formatShortEventDate } from "@shared/events";
import { guestItemStatus, reservationsHiddenText, formatReservedUntil, type MyItemGift, takenByOthers, takenLast } from "@shared/gifts";
import { groupGiftPath } from "@shared/group-gifts";
import { readListDesign } from "@shared/list-design";
import { CLEAR_FILTERS, filterListItems, NO_FILTERS, NO_MATCHES } from "@shared/list-filters";
import type { PublicListItem, PublicListPageData } from "@shared/public-list-page-types";
import { classifyStoreLink, registryStoreFor } from "@shared/retailers";
import { findSharedItem, itemShareMessage, itemSharePath, SHARED_ITEM_HEADING, SHARED_ITEM_MISSING } from "@shared/item-share";

import { AccountPrompt } from "@/components/account-prompt";
import { DesignedListGifts, ListAccentColors, ListPictureBehind, useListBackdrop, useListGround } from "@/components/designed-list";
import { HeaderMenu } from "@/components/header-menu";
import { Icon } from "@/components/icon";
import { KeyboardScrollView } from "@/components/keyboard";
import { Notice } from "@/components/notice";
import { CoverSheet } from "@/components/public-list/cover-sheet";
import { FundSheet } from "@/components/public-list/fund-sheet";
import { GiftSheet, type GiftStep, type ItemShop } from "@/components/public-list/gift-sheet";
import { GroupGiftSheet } from "@/components/public-list/group-gift-sheet";
import { DesignedPublicListHero, PublicListHero } from "@/components/public-list/hero";
import { GuestItemCard, type GuestItemActions } from "@/components/public-list/item-card";
import { ListFilterButtons, ListFilterSheet, type FilterKind } from "@/components/public-list/list-filters";
import { SuggestSheet } from "@/components/public-list/suggest-sheet";
import { ReportSheet } from "@/components/report-sheet";
import { TakenSheet } from "@/components/public-list/taken-sheet";
import { Button, Card, EmptyState, Field, IconButton, LoadingState, ProgressBar, Text } from "@/components/ui";
import { errorMessage } from "@/lib/data";
import { formatDollars, formatPrice } from "@/lib/format";
import { useConfirmGift, usePublicList, type EventLink } from "@/lib/public-list-data";
import { UpdateFailedNotice, updatingHeader, useUpdateStatus } from "@/components/update-status";
import { usePullToRefresh } from "@/lib/pull-to-refresh";
import { SITE_URL } from "@/lib/supabase";
import { radius, spacing, useTheme } from "@/lib/theme";
import { openSite, openWebView } from "@/lib/web";
import { column, Grid, pageContent, WIDE_PAGE_WIDTH } from "@/lib/layout";

/** The sheets besides the gift sheet: a gift fund, covering an item the owners bought, a new group gift, a suggestion. */
type OtherSheet = { kind: "fund"; fundId: string; again?: boolean } | { kind: "cover" | "groupGift" | "details"; itemId: string } | { kind: "suggest" };

const PART_LABEL = { host: "You're hosting", yes: "You're going", maybe: "You said maybe", pending: "You haven't replied" } as const;

/** The store names for an item: where it's from, and whether it's on the owners' own registry there. */
// iPhone opens a sheet only once the one before it has slid away.
const AFTER_CLOSE_MS = Platform.OS === "ios" ? 600 : 0;

function shopFor(item: PublicListItem, page: PublicListPageData): ItemShop {
  if (!item.external_url) return {};
  let host = item.external_url;
  try {
    host = new URL(item.external_url).hostname.replace(/^www\./, "");
  } catch {
    // Not a full address: show it as it is.
  }
  const registryStoreName = page.showStoreRegistries ? registryStoreFor(item.external_url, page.linkedStores)?.name : undefined;
  return { shopName: registryStoreName || classifyStoreLink(item.external_url)?.store.name || host, registryStoreName };
}

/** An event link from the list's page: the host's own event screen, or the guest's invitation. */
function openEvent(href: string) {
  const hosted = href.match(/^\/dashboard\/events\/([^/?#]+)/);
  if (hosted) router.push({ pathname: "/events/[eventId]", params: { eventId: hosted[1] } });
  else openSite(href);
}

/** For the list's own managers: a line above the header with a link to where they edit it, as on the website (src/components/guest-view-bar.tsx). */
function GuestViewBar({ registryId }: { registryId: string }) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.md }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <Icon name="eye" size={15} color={theme.textTertiary} />
        <Text variant="footnote" tone="tertiary">
          Guest view
        </Text>
      </View>
      <Pressable
        accessibilityRole="link"
        hitSlop={12}
        onPress={() => router.push({ pathname: "/registry/[id]", params: { id: registryId } })}
        style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
      >
        <Icon name="edit" size={14} color={theme.tint} />
        <Text variant="footnote" tone="tint" style={{ fontWeight: "600" }}>
          Edit list
        </Text>
      </Pressable>
    </View>
  );
}

export default function PublicListScreen() {
  // `item` is set by an item's link (/r/<slug>?item=<id>): that item shows first.
  const { slug, event, g, item: itemParam } = useLocalSearchParams<{ slug: string; event?: string; g?: string; item?: string }>();
  const link: EventLink | null = useMemo(
    () => (typeof event === "string" && event && typeof g === "string" && g ? { event, token: g } : null),
    [event, g],
  );
  const theme = useTheme();
  const page = usePublicList(slug, link);
  const pull = usePullToRefresh(page.refetch);
  const update = useUpdateStatus(page, pull.refreshing);
  const confirm = useConfirmGift();
  const [sheet, setSheet] = useState<{ itemId: string; step: GiftStep } | null>(null);
  // The email this guest asked for the owner's address with, so every item's sheet says so.
  const [askedAs, setAskedAs] = useState<string | null>(null);
  // The other sheets: one at a time, like the gift sheet.
  const [other, setOther] = useState<OtherSheet | null>(null);
  const [filters, setFilters] = useState(NO_FILTERS);
  // The filter whose choices are open. It stays set while its sheet slides away.
  const [filterKind, setFilterKind] = useState<FilterKind>("price");
  const [choosingFilter, setChoosingFilter] = useState(false);
  const [bannerError, setBannerError] = useState<{ itemId: string; message: string } | null>(null);
  const [reporting, setReporting] = useState(false);

  // The website's page for this list. From an invitation, the gift link, so
  // the web view knows who the guest is too.
  const webPath = link
    ? `/e/${encodeURIComponent(link.event)}/gifts?g=${encodeURIComponent(link.token)}&to=${encodeURIComponent(slug)}`
    : `/r/${slug}`;

  const data = page.data;
  // The design its managers picked, or null for a list drawn from its header.
  const look = useMemo(() => readListDesign(data?.design), [data?.design]);
  const backdrop = useListBackdrop(look, data?.registry.photo_url);
  const ground = useListGround(look, data?.registry.photo_url);
  if (data === undefined) {
    if (!page.isError) return <LoadingState />;
    return (
      <EmptyState
        icon="error"
        title="Couldn't load this"
        message={errorMessage(page.error)}
        action={
          <View style={{ gap: spacing.sm, alignItems: "center" }}>
            <Button title="Try again" icon="refresh" variant="secondary" size="medium" onPress={() => page.refetch()} />
            {/* An older website without the app's list loader still has the page. */}
            <Button title="Open the website's page" variant="ghost" size="medium" onPress={() => openWebView(webPath, { replace: true })} />
          </View>
        }
      />
    );
  }
  if (data === null) {
    // The website's not-found page for a list says the same.
    return (
      <EmptyState
        icon="gift"
        title="This link doesn't open a list"
        message="The link may be wrong or out of date. Ask the person who sent it for the current link."
      />
    );
  }

  const share = () => {
    const url = `${SITE_URL}/r/${data.registry.slug}`;
    Share.share(Platform.OS === "ios" ? { url } : { message: url });
  };
  const actions: GuestItemActions = {
    openGift: (item, step) => setSheet({ itemId: item.id, step }),
    cover: (item) => setOther({ kind: "cover", itemId: item.id }),
    details: (item) => setOther({ kind: "details", itemId: item.id }),
    openGroupGift: (token) => openSite(groupGiftPath(token)),
    // A private list's link opens only for its managers, so its items get no
    // links. An older website doesn't say, and gets none either.
    share: data.shareable
      ? (item) => {
          const url = `${SITE_URL}${itemSharePath(data.registry.slug, item.id)}`;
          const message = itemShareMessage(item.title, data.registry.title);
          Share.share(Platform.OS === "ios" ? { url, message } : { message: `${message}\n${url}`, title: item.title }).catch(() => {});
        }
      : undefined,
  };
  const shared = findSharedItem(data.items, itemParam);
  const cardFor = (item: PublicListItem) => (
    <GuestItemCard
      key={item.id}
      item={item}
      gift={data.myItemGifts[item.id]}
      cookieValue={data.myGifts.items?.[item.id]}
      reservedQty={data.reservedCounts[item.id] ?? 0}
      coveredQty={data.coverCounts[item.id] ?? 0}
      claimedBy={data.fellowGuests?.claims[item.id]}
      claimedByReserved={data.fellowGuests?.reservedClaims[item.id]}
      groupGift={data.groupGifts?.mine[item.id]}
      selfPurchasedLabel={data.selfPurchasedLabel}
      shop={shopFor(item, data)}
      actions={actions}
      categoryName={data.categories.find((c) => c.id === item.category_id)?.name}
    />
  );

  // Signed out, with a gift on this list: the account offer (AccountPrompt
  // shows only then). A secret giver's gifts are saved without their email,
  // so no account finds them.
  const giftsGivenHere = data.guestPrefill?.secretGiver
    ? 0
    : Object.keys(data.myItemGifts).length + Object.keys(data.myGifts.funds ?? {}).length;

  // Reservations this guest hasn't confirmed yet, for the banner.
  const openReservations = data.items.filter((i) => !i.is_parent_purchased && data.myItemGifts[i.id]?.status === "reserved");

  const statusFor = (item: PublicListItem) =>
    guestItemStatus(item, {
      gift: data.myItemGifts[item.id],
      cookieValue: data.myGifts.items?.[item.id],
      reservedQty: data.reservedCounts[item.id] ?? 0,
      coveredQty: data.coverCounts[item.id] ?? 0,
      groupGift: data.groupGifts?.mine[item.id],
      groupGiftsOn: Boolean(data.groupGifts),
    });
  const canStartGroupGift = (item: PublicListItem) => statusFor(item).canStartGroupGift;
  const startGroupGift = (item: PublicListItem) => {
    setSheet(null);
    setTimeout(() => setOther({ kind: "groupGift", itemId: item.id }), AFTER_CLOSE_MS);
  };

  const shown = filterListItems(data.items, filters);
  const byCategory = new Map<string | null, PublicListItem[]>();
  // What's taken goes last in each section, as on the website.
  for (const item of takenLast(shown, (i) => takenByOthers(statusFor(i)))) {
    const list = byCategory.get(item.category_id) ?? [];
    list.push(item);
    byCategory.set(item.category_id, list);
  }
  const sections = [
    ...data.categories.map((c) => ({ key: c.id, title: c.name, items: byCategory.get(c.id) ?? [] })),
    { key: "other", title: "Other Items", items: byCategory.get(null) ?? [] },
  ].filter((section) => section.items.length > 0);

  const sheetItem = sheet ? data.items.find((i) => i.id === sheet.itemId) : undefined;
  const empty = data.items.length === 0 && data.cashFunds.length === 0;
  // Gift funds go above the items or after them, as the owner chose. An older
  // website sends no position: that's the top, where they always were.
  const fundsAt = data.fundsPosition ?? "top";
  const funds =
    data.cashFunds.length > 0 ? (
      <View style={{ gap: spacing.md }}>
        <Text variant="title">Gift Funds</Text>
        {data.cashFunds.map((fund) => (
          <FundCard
            key={fund.id}
            fund={fund}
            given={data.myGifts.funds?.[fund.id]}
            onOpen={() => setOther({ kind: "fund", fundId: fund.id })}
            onGiveAgain={() => setOther({ kind: "fund", fundId: fund.id, again: true })}
          />
        ))}
      </View>
    ) : null;

  // The gifts, with any notices above them.
  const gifts = (
    <>
      {update === "failed" ? <UpdateFailedNotice title="Couldn't update this list" onRetry={() => page.refetch()} /> : null}

      {data.hideReservations ? <HiddenNotice page={data} /> : null}
      {data.santaFor ? (
        <Notice
          icon="gift"
          tone="accent"
          title={`You're ${data.santaFor}'s Secret Santa.`}
          message={`${data.santaFor} sees “Secret Santa” instead of your name.`}
        />
      ) : null}
      {data.listEvents.length > 0 ? (
        <Notice icon="calendar" tone="tint" title={data.listEvents.length === 1 ? "Event with this list" : "Events with this list"}>
          <View style={{ gap: spacing.sm, paddingLeft: 46 }}>
            {data.listEvents.map((e) => (
              <Pressable key={e.id} accessibilityRole="link" onPress={() => openEvent(e.href)} hitSlop={4}>
                <Text variant="footnote" tone="tertiary">
                  <Text variant="footnote" tone="tint" style={{ fontWeight: "600" }}>
                    {e.title}
                  </Text>
                  {` · ${e.eventDate ? formatShortEventDate(e.eventDate) : eventTypeLabel(e.eventType)} · ${PART_LABEL[e.part]}`}
                </Text>
              </Pressable>
            ))}
          </View>
        </Notice>
      ) : null}
      {data.fellowGuests ? (
        <Notice
          icon="people"
          tone="success"
          title={`You're shopping as a guest of ${data.fellowGuests.eventTitle}`}
          message={`You can see what other guests reserved. ${
            data.fellowGuests.ownerName ? `${data.fellowGuests.ownerName} can't` : "The list's owner can't"
          } until the day after.`}
          secondary={{ title: "Everyone's lists", onPress: () => openSite(`/e/${data.fellowGuests!.eventSlug}`) }}
        />
      ) : null}

      {openReservations.map((item) => (
        <ReservationBanner
          key={item.id}
          item={item}
          gift={data.myItemGifts[item.id]}
          busy={confirm.isPending && confirm.variables === data.myItemGifts[item.id].purchaseId}
          error={bannerError?.itemId === item.id ? bannerError.message : null}
          onBought={() => {
            setBannerError(null);
            confirm.mutate(data.myItemGifts[item.id].purchaseId, {
              onSuccess: () => setSheet({ itemId: item.id, step: "done" }),
              onError: (e) => setBannerError({ itemId: item.id, message: errorMessage(e) }),
            });
          }}
          onBuy={() => setSheet({ itemId: item.id, step: "buy" })}
          onRelease={() => setSheet({ itemId: item.id, step: "release" })}
        />
      ))}

      {/* Once a signed-out guest has given on this list, the card stays until they close it. */}
      {giftsGivenHere > 0 ? (
        <AccountPrompt
          context="gift"
          giftCount={giftsGivenHere}
          returnTo={`/r/${data.registry.slug}`}
          email={data.guestPrefill?.email}
          name={data.guestPrefill?.name}
        />
      ) : null}

      {/* From an item's link: that item first, with the same card as in its category. */}
      {shared === "missing" ? <Notice icon="gift" tone="neutral" title={SHARED_ITEM_MISSING} /> : null}
      {shared && shared !== "missing" ? (
        <View style={{ gap: spacing.md }}>
          <Text variant="title">{SHARED_ITEM_HEADING}</Text>
          <Grid minColumnWidth={340} pageWidth={WIDE_PAGE_WIDTH}>
            {cardFor(shared)}
          </Grid>
        </View>
      ) : null}

      {empty ? (
        <Text variant="callout" tone="tertiary" style={{ textAlign: "center", paddingVertical: spacing.xl }}>
          This registry doesn&apos;t have any items yet.
        </Text>
      ) : null}

      {fundsAt === "top" ? funds : null}

      {data.items.length > 8 ? (
        <View style={{ gap: spacing.md }}>
          <Field
            value={filters.search}
            onChangeText={(search) => setFilters((current) => ({ ...current, search }))}
            placeholder="Search items"
            accessibilityLabel="Search items"
            returnKeyType="search"
            clearButtonMode="while-editing"
            leading={<Icon name="search" size={16} color={theme.textTertiary} />}
          />
          <ListFilterButtons
            items={data.items}
            filters={filters}
            onOpen={(kind) => {
              setFilterKind(kind);
              setChoosingFilter(true);
            }}
          />
        </View>
      ) : null}
      {data.items.length > 0 && shown.length === 0 ? (
        <View style={{ alignItems: "center", gap: spacing.sm }}>
          <Text variant="callout" tone="tertiary" style={{ textAlign: "center" }}>
            {NO_MATCHES}
          </Text>
          <Button title={CLEAR_FILTERS} variant="ghost" size="small" onPress={() => setFilters(NO_FILTERS)} />
        </View>
      ) : null}

      {sections.map((section) => (
        <View key={section.key} style={{ gap: spacing.md }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
            <Text variant="title">{section.title}</Text>
            <View style={{ borderRadius: radius.pill, backgroundColor: theme.surfaceAlt, paddingHorizontal: 8, paddingVertical: 2 }}>
              <Text variant="caption" tone="secondary">
                {section.items.length}
              </Text>
            </View>
          </View>
          <Grid minColumnWidth={340} pageWidth={WIDE_PAGE_WIDTH}>
            {section.items.map(cardFor)}
          </Grid>
        </View>
      ))}

      {fundsAt === "bottom" ? funds : null}

      <View style={{ alignItems: "center", gap: spacing.sm }}>
        <Button title="Suggest an item" icon="add" variant="secondary" size="medium" onPress={() => setOther({ kind: "suggest" })} />
      </View>
    </>
  );

  return (
    <>
      <Stack.Screen
        options={{
          title: data.registry.title,
          ...updatingHeader(update, theme.textSecondary),
          headerRight: () => (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
              <IconButton icon="share" accessibilityLabel="Share the list's link" onPress={share} />
              {/* Report, rarely used, in a quiet "…" (the website's is in the footer). */}
              {!data.viewerManages ? (
                <HeaderMenu
                  accessibilityLabel="More actions for this list"
                  title={data.registry.title}
                  color={theme.textTertiary}
                  choices={[{ label: "Report", icon: "flag", onPress: () => setReporting(true) }]}
                />
              ) : null}
            </View>
          ),
        }}
      />
      {!data.viewerManages ? (
        <ReportSheet visible={reporting} onClose={() => setReporting(false)} target={{ kind: "list", slug: data.registry.slug }} />
      ) : null}
      {/* A designed list's scene or photo. The scroll view is transparent then. */}
      <ListPictureBehind look={look} photoUrl={data.registry.photo_url} />
      <KeyboardScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        style={{ backgroundColor: backdrop ?? theme.background }}
        contentContainerStyle={
          look ? { paddingBottom: 120, ...ground } : pageContent({ padding: spacing.lg, gap: spacing.xl, paddingBottom: 120 }, WIDE_PAGE_WIDTH)
        }
        refreshControl={<RefreshControl {...pull} tintColor={theme.tint} />}
      >
        {look ? (
          <>
            {data.viewerManages ? (
              // On the app's own background, above the design, so it reads on any picture.
              <View style={{ backgroundColor: theme.background }}>
                <View style={[column(WIDE_PAGE_WIDTH), { paddingVertical: spacing.sm }]}>
                  <GuestViewBar registryId={data.registry.id} />
                </View>
              </View>
            ) : null}
            <ListAccentColors look={look}>
              <DesignedPublicListHero page={data} look={look} />
              <DesignedListGifts look={look} photoUrl={data.registry.photo_url}>
                {gifts}
              </DesignedListGifts>
            </ListAccentColors>
          </>
        ) : (
          <>
            {data.viewerManages ? <GuestViewBar registryId={data.registry.id} /> : null}
            <PublicListHero page={data} />
            {gifts}
          </>
        )}
      </KeyboardScrollView>

      <ListFilterSheet
        visible={choosingFilter}
        kind={filterKind}
        items={data.items}
        filters={filters}
        onChange={setFilters}
        onClose={() => setChoosingFilter(false)}
      />

      {sheet && sheetItem ? (
        <GiftSheet
          key={`${sheet.itemId}:${sheet.step}`}
          item={sheetItem}
          page={data}
          gift={data.myItemGifts[sheetItem.id] ?? null}
          shop={shopFor(sheetItem, data)}
          step={sheet.step}
          link={link}
          askedAs={askedAs}
          onAsked={setAskedAs}
          onClose={() => setSheet(null)}
          onGroupGift={canStartGroupGift(sheetItem) ? () => startGroupGift(sheetItem) : undefined}
        />
      ) : null}
      {otherSheet(other, data, link, () => setOther(null))}
    </>
  );
}

/** The sheet for a gift fund, a cover, a new group gift or a suggestion, or null. */
function otherSheet(
  other: OtherSheet | null,
  data: PublicListPageData,
  link: EventLink | null,
  onClose: () => void,
) {
  if (!other) return null;
  if (other.kind === "suggest") return <SuggestSheet registryId={data.registry.id} link={link} prefill={data.guestPrefill} onClose={onClose} />;
  if (other.kind === "fund") {
    const fund = data.cashFunds.find((f) => f.id === other.fundId);
    return fund ? (
      <FundSheet fund={fund} page={data} given={other.again ? undefined : data.myGifts.funds?.[fund.id]} link={link} onClose={onClose} />
    ) : null;
  }
  const item = data.items.find((i) => i.id === other.itemId);
  if (!item) return null;
  if (other.kind === "groupGift") return <GroupGiftSheet item={item} page={data} link={link} onClose={onClose} />;
  if (other.kind === "details") {
    const { tag } = guestItemStatus(item, { reservedQty: data.reservedCounts[item.id] ?? 0, coveredQty: data.coverCounts[item.id] ?? 0 });
    return <TakenSheet item={item} shop={shopFor(item, data)} tagKind={tag?.kind} parentName={data.parentName} onClose={onClose} />;
  }
  const gift = data.myItemGifts[item.id] ?? null;
  const { availableToGift } = guestItemStatus(item, { gift, coveredQty: data.coverCounts[item.id] ?? 0 });
  return <CoverSheet key={item.id} item={item} page={data} shop={shopFor(item, data)} gift={gift} availableToGift={availableToGift} link={link} onClose={onClose} />;
}

/** Tells the list's owner that what's been reserved is hidden from them. */
function HiddenNotice({ page }: { page: PublicListPageData }) {
  const text = reservationsHiddenText({
    turnedOnByExchange: page.hiddenByExchange,
    turnedOnByEvent: page.hiddenByEvent,
    level: page.giftVisibility,
    someRevealed: page.giftsRevealed,
  });
  return (
    <Notice
      icon="eyeSlash"
      tone="neutral"
      title={text.title}
      message={text.why}
      secondary={{
        title: "Change this in settings",
        onPress: () => router.push({ pathname: "/registry/[id]/settings/reserved", params: { id: page.registry.id } }),
      }}
    />
  );
}

/**
 * At the top of the list, for a guest with a reservation they haven't
 * confirmed, so coming back from the store, or the next day, they don't have
 * to find the item to finish. The website's ReservationBanner says the same.
 */
function ReservationBanner({
  item,
  gift,
  busy,
  error,
  onBought,
  onBuy,
  onRelease,
}: {
  item: PublicListItem;
  gift: MyItemGift;
  busy: boolean;
  error: string | null;
  onBought: () => void;
  onBuy: () => void;
  onRelease: () => void;
}) {
  return (
    <Notice
      icon="clock"
      tone="accent"
      title={`You reserved the ${item.title}`}
      message={`${gift.reservedUntil ? `Reserved for you until ${formatReservedUntil(gift.reservedUntil)}. ` : ""}Did you buy it?`}
    >
      {error ? (
        <Text variant="footnote" tone="danger" style={{ paddingLeft: 46 }}>
          {error}
        </Text>
      ) : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, paddingLeft: 46 }}>
        <Button title="Yes, I bought it" size="small" loading={busy} onPress={onBought} />
        <Button title={item.external_url ? "Shop at store" : "View details"} size="small" variant="secondary" onPress={onBuy} />
        <Button title="Cancel reservation" size="small" variant="ghost" onPress={onRelease} />
      </View>
    </Notice>
  );
}

/** A gift fund: how much is raised toward its goal, and Contribute, or what this guest gave. */
function FundCard({
  fund,
  given,
  onOpen,
  onGiveAgain,
}: {
  fund: PublicListPageData["cashFunds"][number];
  /** Everything this guest gave to the fund. */
  given?: number;
  onOpen: () => void;
  onGiveAgain: () => void;
}) {
  const goal = fund.goal_amount && fund.goal_amount > 0 ? fund.goal_amount : null;
  // A fund is never done, as on the website: after giving, the guest can give
  // again, until a goal is reached, since the database refuses a gift past it.
  const canGive = goal == null || goal - fund.current_amount > 0;
  return (
    <Card style={{ gap: spacing.md }}>
      <Text variant="headline">{fund.title}</Text>
      {fund.description ? (
        <Text variant="footnote" tone="secondary">
          {fund.description}
        </Text>
      ) : null}
      {goal ? (
        <View style={{ gap: 6 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
            <Text variant="footnote">{formatDollars(fund.current_amount)} raised</Text>
            <Text variant="footnote">{formatDollars(goal)} goal</Text>
          </View>
          <ProgressBar value={fund.current_amount / goal} />
          <Text variant="caption" tone="tertiary">
            {formatDollars(Math.max(0, goal - fund.current_amount))} remaining
          </Text>
        </View>
      ) : null}
      <View style={{ flexDirection: "row", justifyContent: "flex-end" }}>
        {given ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, flexWrap: "wrap", justifyContent: "flex-end" }}>
            <Text variant="footnote" tone="secondary" style={{ fontWeight: "600" }}>
              You gave {formatPrice(given)}
            </Text>
            <Button title="View details" variant="ghost" size="small" onPress={onOpen} />
            {canGive ? <Button title="Give again" icon="fund" variant="secondary" size="small" onPress={onGiveAgain} /> : null}
          </View>
        ) : (
          <Button title="Contribute" icon="fund" size="small" onPress={onOpen} />
        )}
      </View>
    </Card>
  );
}
