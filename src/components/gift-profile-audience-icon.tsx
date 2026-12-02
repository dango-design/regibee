"use client";

import type { ComponentType } from "react";
import { Button as AriaButton } from "react-aria-components";
import { Globe, Handshake, Lock, Users } from "lucide-react";
import { Tooltip } from "@/components/base/tooltip/tooltip";
import type { GiftProfileAudience } from "@/lib/gift-profile";

type Icon = ComponentType<{ className?: string; "aria-hidden"?: boolean }>;

const AUDIENCE_ICONS: Record<GiftProfileAudience, Icon> = {
  private: Lock,
  friends: Handshake,
  followers: Users,
  everyone: Globe,
};

const AUDIENCE_WORDS: Record<GiftProfileAudience, string> = {
  private: "Only you see this",
  friends: "Friends see this",
  followers: "Followers see this",
  everyone: "Everyone sees this",
};

/** Who sees a part of your gift profile, as an icon with the words in a tooltip. */
export function AudienceIcon({ audience }: { audience: GiftProfileAudience }) {
  const Icon = AUDIENCE_ICONS[audience];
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
