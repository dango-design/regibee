import { isStaleDeployError } from "./stale-deploy.ts";

// A server action's promise rejects when no answer comes back: the connection
// dropped, the server crashed, or the page is from before the last deploy and
// the server no longer knows the action. Code after the `await` then never
// runs, so a button set to "Saving…" stays that way. Every component that
// waits for an action uses `answerFrom` so that can't happen.

/** For a change that's safe to make twice, such as a setting. */
export const TRY_AGAIN = "Something went wrong. Try again.";

/** For anything that would happen twice if tried again, such as an added item. */
export const MAY_HAVE_SAVED = "This may have been saved. Reload the page to check before you try again.";

/** The action never ran, so there's nothing to check. Trying again without reloading would fail the same way. */
export const SITE_UPDATED = "Regibee was updated. Reload the page and try again.";

/** The same, for a form where someone writes more than a line or two. Reloading loses it. */
export const SITE_UPDATED_COPY = "Regibee was updated. Copy any words you want to keep, then reload the page and try again.";

/** What to show for a server action that threw. Throws a redirect again: Next.js is already opening the next page. */
export function noAnswer(thrown: unknown, error = TRY_AGAIN, updated = SITE_UPDATED): string {
  if (isRedirect(thrown)) throw thrown;
  return isStaleDeployError(thrown) ? updated : error;
}

/**
 * What a server action answered, or `{ error }` when no answer came back.
 * `error` is the message to show then. Use MAY_HAVE_SAVED, or words of the
 * form's own, when the action may have finished before its answer was lost.
 * `updated` is the message for a page from before the last deploy.
 */
export async function answerFrom<P extends Promise<unknown>>(
  action: P,
  error = TRY_AGAIN,
  updated = SITE_UPDATED,
): Promise<Awaited<P> | NoAnswer<Awaited<P>>> {
  try {
    return await action;
  } catch (thrown) {
    return { error: noAnswer(thrown, error, updated) } as NoAnswer<Awaited<P>>;
  }
}

/** An error, with the answer's other fields missing, so a component can read them without a check first. */
type NoAnswer<T> = [Extract<T, object>] extends [never] ? { error: string } : ErrorIn<Extract<T, object>>;
type ErrorIn<T> = T extends object ? { error: string } & Partial<Omit<T, "error">> : never;

/** Next.js marks the error an action's redirect() throws with a digest like "NEXT_REDIRECT;push;/login;307;". */
function isRedirect(thrown: unknown): boolean {
  const digest = thrown instanceof Error && "digest" in thrown ? thrown.digest : null;
  return typeof digest === "string" && digest.startsWith("NEXT_REDIRECT;");
}
