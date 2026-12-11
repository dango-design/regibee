import { userEvent } from "storybook/test";

/**
 * Types into a field like `userEvent.type`, and also works when the
 * preview frame doesn't have focus.
 *
 * In local Storybook, the preview frame often doesn't have focus: you clicked
 * a story in the sidebar or the Rerun button, or you're in another window.
 * The browser then sends no focus events. `userEvent.type` sets the field's
 * value through its own setter, which it adds only when the field gets a
 * focus event. Without that setter, each key goes through the value tracking
 * React keeps on the field, so React sees no change and never calls the
 * field's `onChange`. The field shows the text while the component's state
 * stays empty. The next render then clears the field.
 *
 * The Story screenshots check runs in Playwright, whose pages always act as
 * if they have focus, so it doesn't see this problem.
 *
 * Pass `skipClick` when the story has already clicked the field, for example
 * to wait a frame between the click and the typing. Pass `replace` to clear
 * what the field holds first.
 */
export async function typeInto(
  field: HTMLElement,
  text: string,
  { skipClick = false, replace = false } = {},
) {
  if (!skipClick) await userEvent.click(field);
  // Sends the focus event the browser skipped. user-event's listener for it
  // adds the setter.
  if (!field.ownerDocument.hasFocus()) field.dispatchEvent(new FocusEvent("focus"));
  if (replace) await userEvent.clear(field);
  await userEvent.type(field, text, { skipClick: true });
}
