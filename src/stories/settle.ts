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
