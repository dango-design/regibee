"use server";

import { revalidatePath } from "next/cache";
import { requireAccount } from "@/lib/require-account";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { getEventForManager, getEventHosts, getSignupSheet } from "@/lib/events-server";
import { canEditEvent, canPlan, roleError } from "@/lib/event-host-roles";
import { eventDesign, storedDesign, withScene } from "@/lib/event-design";
import { eventScene } from "@/lib/event-scenes";
import { applyPlanChanges, setPlanShown } from "@/lib/event-planning-server";

// The hosts' changes to an event's plan (src/lib/event-planning.ts). Every
// host sees the Planning tab. Changing it takes a host who can plan
// (canPlan in src/lib/event-host-roles.ts), which includes the sign-up rows a
// plan adds. Putting something from the plan on the invitation changes the
// event, so that takes a host who can edit it.

type Result<T = object> = ({ error: null } & T) | { error: string };

async function requireHost(eventId: string, need: "plan" | "edit" = "plan") {
  const { user, error } = await requireAccount();
  if (error || !user) return { error: error ?? "You need an account to do this." } as const;
  const found = await getEventForManager(eventId, user.id);
  if (!found) return { error: "That event wasn't found, or you can't manage it." } as const;
  if (!canPlan(found.role) || (need === "edit" && !canEditEvent(found.role))) return { error: roleError(found.role) } as const;
  return { error: null, user, event: found.event } as const;
}

function revalidate(event: { id: string; slug: string }) {
  revalidatePath(`/dashboard/events/${event.id}`);
  // A supply or a to-do that asks guests is on the invitation's sign-up sheet.
  revalidatePath(`/e/${event.slug}`);
}

/**
 * Shows the event's Planning tab, starting a plan when there is none, or hides
 * it. A hidden plan stays saved and comes back with the tab.
 */
export async function showPlanningTab(eventId: string, shown: boolean): Promise<Result> {
  const access = await requireHost(eventId);
  if (access.error !== null) return { error: access.error };
  const saved = await setPlanShown(eventId, shown === true);
  if (saved.error) return { error: saved.error };
  revalidate(access.event);
  return { error: null };
}

/**
 * Saves what a host changed on the plan: the rows and fields that differ
 * (planChanges in src/lib/event-planning.ts). `missed` is how many emails to
 * guests about a removed sign-up row didn't go out (missedEmailsNotice).
 */
export async function saveEventPlan(eventId: string, changes: unknown): Promise<Result<{ missed: number }>> {
  const access = await requireHost(eventId);
  if (access.error !== null) return { error: access.error };
  const [sheet, hosts] = await Promise.all([getSignupSheet(eventId), getEventHosts(access.event)]);
  const saved = await applyPlanChanges(
    access,
    changes,
    sheet,
    hosts.map((host) => host.userId),
  );
  revalidate(access.event);
  return saved;
}

/**
 * Puts an illustrated scene behind the invitation, from the plan's theme. The
 * rest of the design stays as it is (withScene). Guests see it at once.
 */
export async function putSceneOnInvitation(eventId: string, sceneId: string): Promise<Result> {
  const access = await requireHost(eventId, "edit");
  if (access.error !== null) return { error: access.error };
  const scene = eventScene(sceneId);
  if (!scene) return { error: "That design wasn't found." };
  const design = storedDesign(withScene(eventDesign(access.event.design), scene.id));
  const { error } = await supabaseAdmin.from("events").update({ design }).eq("id", eventId);
  if (error) return { error: "The design wasn't changed. Try again." };
  revalidate(access.event);
  return { error: null };
}
