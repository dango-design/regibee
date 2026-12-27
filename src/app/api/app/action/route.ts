import { NextResponse } from "next/server";
import * as accountEmail from "@/lib/actions/account-email";
import * as addressRequests from "@/lib/actions/address-requests";
import * as categories from "@/lib/actions/categories";
import * as elfsterSync from "@/lib/actions/elfster-sync";
import * as emailPreviews from "@/lib/actions/email-previews";
import * as eventComments from "@/lib/actions/event-comments";
import * as eventMessages from "@/lib/actions/event-messages";
import * as eventPlanning from "@/lib/actions/event-planning";
import * as eventSends from "@/lib/actions/event-sends";
import * as events from "@/lib/actions/events";
import * as followInvites from "@/lib/actions/follow-invites";
import * as follows from "@/lib/actions/follows";
import * as giftCheckIn from "@/lib/actions/gift-check-in";
import * as giftHistory from "@/lib/actions/gift-history";
import * as giftIdeas from "@/lib/actions/gift-ideas";
import * as giftThanks from "@/lib/actions/gift-thanks";
import * as giftVisibility from "@/lib/actions/gift-visibility";
import * as giftProfile from "@/lib/actions/gift-profile";
import * as groupGifts from "@/lib/actions/group-gifts";
import * as groups from "@/lib/actions/groups";
import * as guestTags from "@/lib/actions/guest-tags";
import * as inspirations from "@/lib/actions/inspirations";
import * as itemDetails from "@/lib/actions/item-details";
import * as itemOrder from "@/lib/actions/item-order";
import * as listOrder from "@/lib/actions/list-order";
import * as places from "@/lib/actions/places";
import * as profile from "@/lib/actions/profile";
import * as pushes from "@/lib/actions/pushes";
import * as registry from "@/lib/actions/registry";
import * as reports from "@/lib/actions/reports";
import * as saved from "@/lib/actions/saved";
import * as signups from "@/lib/actions/signups";
import * as tax from "@/lib/actions/tax";
import { appCallRefusal } from "@/lib/app-guest-calls";
import { appError, identifyAppCaller, navigationFromError, runAsAppUser } from "@/lib/app-request";
import { noteNewAccount } from "@/lib/new-accounts";
import { SIGNUP_SOURCE_HEADER } from "@/lib/signup-source";

export const dynamic = "force-dynamic";

// POST { action: "<module>.<name>", args: [...] } → runs one of the website's
// server actions as the app's user, and returns what it returned:
// { result }, or { redirect } / { notFound } where the website would have
// gone to another page.
//
// Every export of a "use server" file is already a public endpoint the
// website's pages call, and each one checks who's asking. This route reaches
// the same functions with the app's access token instead of the website's
// cookies, so it lets nobody do anything they couldn't do on the website.
//
// An argument written { "$form": { name: value } } arrives as FormData, for
// the actions that read forms.
//
// A guest's anonymous session may run only the guest actions in
// src/lib/app-guest-calls.ts, and a request with no token none at all.
const MODULES: Record<string, Record<string, unknown>> = {
  accountEmail,
  addressRequests,
  categories,
  elfsterSync,
  emailPreviews,
  eventComments,
  eventMessages,
  eventPlanning,
  eventSends,
  events,
  followInvites,
  follows,
  giftCheckIn,
  giftHistory,
  giftIdeas,
  giftThanks,
  giftVisibility,
  giftProfile,
  groupGifts,
  groups,
  guestTags,
  inspirations,
  itemDetails,
  itemOrder,
  listOrder,
  places,
  profile,
  pushes,
  registry,
  reports,
  saved,
  signups,
  tax,
};

function toArgument(value: unknown): unknown {
  if (value && typeof value === "object" && !Array.isArray(value) && "$form" in value) {
    const fields = (value as { $form: unknown }).$form;
    const form = new FormData();
    if (fields && typeof fields === "object") {
      for (const [name, field] of Object.entries(fields)) {
        for (const one of Array.isArray(field) ? field : [field]) {
          if (one !== null && one !== undefined) form.append(name, String(one));
        }
      }
    }
    return form;
  }
  return value;
}

export async function POST(request: Request) {
  const who = await identifyAppCaller(request);
  if (who.response) return who.response;

  let body: { action?: unknown; args?: unknown };
  try {
    body = await request.json();
  } catch {
    return appError("Invalid request", 400);
  }
  const refusal = appCallRefusal(who.caller, { action: typeof body.action === "string" ? body.action : "" });
  if (refusal) return appError(refusal.error, refusal.status);
  if (who.user) noteNewAccount(who.user, "app", request.headers.get(SIGNUP_SOURCE_HEADER));
  const [moduleName, actionName] = typeof body.action === "string" ? body.action.split(".") : [];
  const action =
    moduleName && actionName && Object.hasOwn(MODULES, moduleName) && Object.hasOwn(MODULES[moduleName], actionName)
      ? MODULES[moduleName][actionName]
      : undefined;
  if (typeof action !== "function") return appError("Unknown action", 404);
  const args = Array.isArray(body.args) ? body.args.map(toArgument) : [];

  try {
    const result = await runAsAppUser(who.accessToken, who.user, () =>
      (action as (...args: unknown[]) => Promise<unknown>)(...args),
    );
    return NextResponse.json({ result: result ?? null });
  } catch (error) {
    try {
      return NextResponse.json(navigationFromError(error));
    } catch {
      console.error(`[app] ${moduleName}.${actionName} failed:`, error);
      return appError("Something went wrong. Try again.", 500);
    }
  }
}
