import { fn } from "storybook/test";
import type { HeldSendActions } from "@/components/held-send";

/**
 * Pretend actions for a message or change notice in a story, since server
 * actions can't run in Storybook: `check` names who gets it, `hold` saves
 * nothing, and `deliver` says it went to everyone named.
 */
export function storyHeldActions<I>(names: string[], extra: { subject?: string; error?: string } = {}): HeldSendActions<I> {
  const emails = names.length;
  return {
    check: fn(async () => ({ error: null, names, emails, ...(extra.subject ? { subject: extra.subject } : {}) })),
    hold: fn(async () => (extra.error ? { error: extra.error } : { error: null, heldId: "held-1", emails })),
    deliver: fn(async () => ({ error: null, sent: emails })),
    undo: fn(async () => ({ error: null })),
  };
}
