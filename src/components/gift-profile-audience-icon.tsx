"use client";

import { Button as AriaButton } from "react-aria-components";
import { AUDIENCE_ICONS } from "@/components/audience-button";
import { Tooltip } from "@/components/base/tooltip/tooltip";
import { audienceIcon } from "@/lib/audience-icons";
import type { GiftProfileAudience } from "@/lib/gift-profile";

const AUDIENCE_WORDS: Record<GiftProfileAudience, string> = {
  private: "Only you see this",
  friends: "Friends see this",
  followers: "Followers see this",
  everyone: "Everyone sees this",
};

/**
 * Who sees a part of your gift profile, as an icon with the words in a
 * tooltip. The icons are the ones in the menu where you choose it.
 */
export function AudienceIcon({ audience }: { audience: GiftProfileAudience }) {
  const Icon = AUDIENCE_ICONS[audienceIcon(audience)];
  const words = AUDIENCE_WORDS[audience];
  return (
    <Tooltip title={words} placement="left">
      <AriaButton
        aria-label={words}
        className="-m-1 flex shrink-0 cursor-default items-center justify-center rounded-md p-1 text-fg-quaternary outline-none hover:text-fg-tertiary focus-visible:ring-2 focus-visible:ring-brand-solid"
      >
        <Icon className="size-3.5" aria-hidden />
      </AriaButton>
    </Tooltip>
  );
}
