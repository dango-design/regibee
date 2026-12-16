// Links the browser extension swapped for store registry links, on a list's
// "Items to check" screen: the website's LinkReview
// (src/components/link-review.tsx), in its words. The extension runs on a
// computer, but the links can be checked and switched back here too.

import * as WebBrowser from "expo-web-browser";
import { useRef, useState } from "react";
import { Alert, View } from "react-native";

import { linkReviewHeading, linkReviewMessage, type LinkSide } from "@shared/link-swaps";
import type { ListPageLinkReview } from "@shared/list-page-types";

import { Notice } from "@/components/notice";
import { Button, Text } from "@/components/ui";
import { errorMessage, useChooseSwappedLink, useFinishLinkReview } from "@/lib/data";
import { radius, spacing, useTheme } from "@/lib/theme";

/** More items than this start folded, as on the website. */
const SHOWN_OPEN = 3;

/**
 * Each switch shows at once and saves in the background, one at a time in the
 * order tapped, so the last tap is the one that sticks.
 */
export function LinkReview({ registryId, reviews }: { registryId: string; reviews: ListPageLinkReview[] }) {
  const choose = useChooseSwappedLink(registryId);
  const finish = useFinishLinkReview(registryId);
  const [open, setOpen] = useState(false);
  // What was picked here, by item, until the list catches up.
  const [picked, setPicked] = useState<Record<string, LinkSide>>({});
  // The saves still to run, one after another.
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const reviewsKey = reviews.map((r) => `${r.itemId} ${r.after}`).join(",");
  const [pickedFor, setPickedFor] = useState(reviewsKey);
  if (pickedFor !== reviewsKey) {
    setPickedFor(reviewsKey);
    setPicked({});
  }

  if (reviews.length === 0) return null;

  function enqueue(save: () => Promise<unknown>) {
    const run = queue.current.then(save, save);
    queue.current = run.catch(() => undefined);
    return run;
  }

  function pick(itemId: string, side: LinkSide) {
    setPicked((current) => ({ ...current, [itemId]: side }));
    enqueue(() => choose.mutateAsync({ itemId, side })).catch((e) => {
      Alert.alert("Couldn't save that", errorMessage(e));
      // Put back what the list shows, unless a later tap already changed it.
      setPicked((current) => {
        if (current[itemId] !== side) return current;
        const { [itemId]: _dropped, ...rest } = current;
        return rest;
      });
    });
  }

  const folds = reviews.length > SHOWN_OPEN;
  return (
    <Notice icon="checkCircle" tone="success" title={linkReviewHeading(reviews)} message={linkReviewMessage(reviews)}>
      {folds ? (
        <View style={{ flexDirection: "row" }}>
          <Button
            title={open ? "Hide items" : "See which items"}
            size="small"
            variant="ghost"
            onPress={() => setOpen((shown) => !shown)}
          />
        </View>
      ) : null}
      {!folds || open
        ? reviews.map((review) => (
            <LinkCard
              key={review.itemId}
              review={review}
              shown={picked[review.itemId] ?? review.shown}
              disabled={finish.isPending}
              onChoose={(side) => pick(review.itemId, side)}
            />
          ))
        : null}
      <View style={{ flexDirection: "row", justifyContent: "flex-end" }}>
        <Button
          title="Looks good"
          size="small"
          loading={finish.isPending}
          // Waits for any switch still saving, since a finished review can't be changed.
          onPress={() =>
            enqueue(() => finish.mutateAsync(reviews.map((r) => r.itemId))).catch((e) =>
              Alert.alert("Couldn't save that", errorMessage(e))
            )
          }
        />
      </View>
    </Notice>
  );
}

function LinkCard({
  review,
  shown,
  disabled,
  onChoose,
}: {
  review: ListPageLinkReview;
  /** The link the item has, counting a switch that's still saving. */
  shown: LinkSide;
  disabled: boolean;
  onChoose: (side: LinkSide) => void;
}) {
  const theme = useTheme();
  const swapped = shown === "after";
  const links = [
    { side: "after" as const, label: "Registry link", url: review.after },
    { side: "before" as const, label: "Old link", url: review.before },
  ];
  return (
    <View style={{ backgroundColor: theme.surface, borderRadius: radius.md, padding: spacing.md, gap: spacing.sm }}>
      <Text variant="subhead" style={{ fontWeight: "600" }}>
        {review.title}
      </Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.md }}>
        {links.map((link) => (
          <Text
            key={link.side}
            variant="footnote"
            tone="secondary"
            accessibilityRole="link"
            accessibilityLabel={`${link.label} for ${review.title}${shown === link.side ? ", in use" : ""}`}
            onPress={() => WebBrowser.openBrowserAsync(link.url)}
          >
            <Text variant="footnote" style={{ color: theme.tint, textDecorationLine: "underline" }}>
              {link.label}
            </Text>
            {shown === link.side ? " (in use)" : ""}
          </Text>
        ))}
      </View>
      <View style={{ flexDirection: "row" }}>
        <Button
          title={swapped ? "Switch back" : "Use registry link"}
          accessibilityLabel={
            swapped ? `Switch back to the old link for ${review.title}` : `Use the registry link for ${review.title}`
          }
          size="small"
          variant="secondary"
          disabled={disabled}
          onPress={() => onChoose(swapped ? "before" : "after")}
        />
      </View>
    </View>
  );
}
