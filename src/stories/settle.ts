import { expect, waitFor } from "storybook/test";

/**
 * Waits until every animation on the page that ends has ended: a dialog
 * zooming in, a menu fading in. Animations that never end, such as a loading
 * spinner, don't count.
 *
 * Call it before a play function clicks something inside a dialog or menu
 * that is still opening. Clicked too early, two things go wrong:
 *
 * - A menu opened from a dialog that is still zooming in is placed against
 *   the dialog's size at that moment, and lands a pixel higher or lower
 *   depending on timing.
 * - React Aria takes a closing menu off the page only once its animations
 *   finish. An option picked while the menu is still animating open can leave
 *   the menu on the page, half closed, for good.
 *
 * People click far slower than a play function, so neither happens to them.
 */
export async function waitForAnimations() {
  await waitFor(() => {
    const running = document
      .getAnimations()
      .filter((animation) => animation.playState !== "finished" && animation.effect?.getTiming().iterations !== Infinity);
    expect(running).toEqual([]);
  });
}

/**
 * Waits until a dialog that just opened has stopped moving focus by itself.
 *
 * React Aria's dialog focuses itself when it opens. Half a second later it
 * focuses itself again if focus is on the dialog or on the page body at that
 * moment (`useDialog`, a fix for VoiceOver on iOS).
 *
 * Closing a dialog on top of it leaves focus on the body for one frame, and
 * then React Aria moves focus back to the button that opened it. It does
 * that only while focus is still on the body. So if the half second ends in
 * that frame, the dialog takes focus and keeps it. A play function that
 * closes a dialog on top within half a second of the first one opening can
 * hit this on a slow machine. EventSendComposer's NoAnswer story did, on
 * GitHub.
 *
 * Call it after the dialog opens, before a step that checks where focus goes
 * back to. People take longer than half a second, so it never happens to them.
 */
export async function waitForDialogFocus() {
  await new Promise((resolve) => setTimeout(resolve, 600));
}
