// Reads the pushes the site sent to phones, from push-catcher.mjs. Like the
// emails, most go out after the site has answered the request, so waitForPush
// waits for them.

import { randomUUID } from "node:crypto";
import { expect } from "./test";
import { db, PUSH_CATCHER_URL } from "./fixtures";
import type { ExpoPushMessage } from "../src/lib/push";

/** A phone with notifications on for this account. Returns its push token. */
export async function addPhone(userId: string): Promise<string> {
  const token = `ExponentPushToken[e2e-${randomUUID()}]`;
  const { error } = await db.from("push_tokens").insert({ token, user_id: userId, platform: "ios" });
  if (error) throw error;
  return token;
}

async function caught(token: string): Promise<ExpoPushMessage[]> {
  const response = await fetch(`${PUSH_CATCHER_URL}/?to=${encodeURIComponent(token)}`);
  return response.json() as Promise<ExpoPushMessage[]>;
}

/** Every push sent to this phone, oldest first, without the random id each carries (pushRefs). */
export async function pushesTo(token: string): Promise<ExpoPushMessage[]> {
  return (await caught(token)).map(({ data: { ref: _ref, ...data }, ...push }) => ({ ...push, data }));
}

/** The id each push to this phone carried, oldest first. The app sends it back when someone taps the push. */
export async function pushRefs(token: string): Promise<(string | undefined)[]> {
  return (await caught(token)).map((push) => push.data.ref);
}

/** Waits for a push with this title. */
export async function waitForPush(token: string, title: string): Promise<ExpoPushMessage> {
  let found: ExpoPushMessage | undefined;
  await expect
    .poll(async () => {
      const pushes = await pushesTo(token);
      found = pushes.find((push) => push.title === title);
      return pushes.map((push) => push.title);
    })
    .toContain(title);
  return found!;
}
