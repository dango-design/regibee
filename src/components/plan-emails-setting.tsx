"use client";

import { SettingCheckbox } from "@/components/setting-checkbox";
import { setPlanEmails } from "@/lib/actions/gift-profile";
import { PLAN_EMAILS_HINT, PLAN_EMAILS_LABEL } from "@/lib/plan-week";

/**
 * The Account page switch for the Monday email about a party's to-dos. It
 * saves as soon as it changes, since the link at the bottom of those emails
 * lands here.
 */
export function PlanEmailsSetting({
  initial,
  action = setPlanEmails,
}: {
  initial: boolean;
  /** Saves the choice. Stories and the demo pass a stand-in. */
  action?: (on: boolean) => Promise<{ success?: boolean; error?: string | null }>;
}) {
  return <SettingCheckbox initial={initial} save={action} label={PLAN_EMAILS_LABEL} hint={PLAN_EMAILS_HINT} />;
}
