// The pledge this account made to each group gift, kept on the phone: the
// pledge's token by the group gift's. With it, someone can change or take
// back what they're chipping in without an account. The website keeps the
// same in its `regibee_group_pledges` cookie (src/lib/group-gifts-server.ts).
//
// Kept like the gifts in my-gifts.ts: per account, or under the phone's own
// key while signed out, and moved to the account when someone signs in.

import { kvStorage } from "@/lib/kv-storage";

const SIGNED_OUT = "my-pledges:signed-out";
const key = (userId: string) => (userId ? `my-pledges:${userId}` : SIGNED_OUT);

/** As many as the website's cookie keeps. The oldest go first. */
const MAX_PLEDGES = 20;

/** Pledge tokens by group gift token. An empty `userId` reads the signed-out ones. */
async function readPledges(userId: string): Promise<Record<string, string>> {
  try {
    const raw = await kvStorage.getItem(key(userId));
    const parsed = raw ? JSON.parse(raw) : null;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return Object.fromEntries(Object.entries(parsed).filter((entry): entry is [string, string] => typeof entry[1] === "string"));
  } catch {
    return {};
  }
}

async function savePledges(userId: string, pledges: Record<string, string>) {
  await kvStorage.setItem(key(userId), JSON.stringify(Object.fromEntries(Object.entries(pledges).slice(-MAX_PLEDGES))));
}

export async function readPledge(userId: string, giftToken: string): Promise<string | null> {
  return (await readPledges(userId))[giftToken] ?? null;
}

/** Saves the pledge, or forgets it with null, once it's taken back. */
export async function rememberPledge(userId: string, giftToken: string, pledgeToken: string | null) {
  const pledges = await readPledges(userId);
  delete pledges[giftToken];
  if (pledgeToken) pledges[giftToken] = pledgeToken;
  await savePledges(userId, pledges);
}

/** Moves the pledges made while signed out to this account. One the account already has stays. */
export async function moveSignedOutPledges(userId: string) {
  if (!userId) return;
  const signedOut = await readPledges("");
  if (Object.keys(signedOut).length === 0) return;
  await savePledges(userId, { ...signedOut, ...(await readPledges(userId)) });
  await kvStorage.removeItem(SIGNED_OUT);
}
