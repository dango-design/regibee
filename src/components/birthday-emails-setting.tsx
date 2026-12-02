"use client";

import { SettingCheckbox } from "@/components/setting-checkbox";
import { setBirthdayEmails } from "@/lib/actions/gift-profile";
import { BIRTHDAY_REMINDER_DAYS } from "@/lib/gift-profile";

/**
 * The Account page switch for birthday reminder emails. It saves as soon as
 * it changes, since the link at the bottom of those emails lands here.
 */
export function BirthdayEmailsSetting({
  initial,
  action = setBirthdayEmails,
}: {
  initial: boolean;
  /** Saves the choice. Stories and the demo pass a stand-in. */
  action?: (on: boolean) => Promise<{ success?: boolean; error?: string | null }>;
}) {
  return (
    <SettingCheckbox
      initial={initial}
      save={action}
      label="Email me before birthdays"
      hint={`${BIRTHDAY_REMINDER_DAYS} days before the birthday of someone you follow, if they show it to you.`}
    />
  );
}
