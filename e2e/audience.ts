// Helpers for the "who sees this" button (src/components/audience-button.tsx)
// and the birthday row (src/components/birthday-field.tsx).

import { expect, type Locator, type Page } from "@playwright/test";
import { chooseOption, waitForReact } from "./fixtures";

/** Opens a "who sees this" button's choices and picks one, such as "Everyone". */
export async function chooseAudience(scope: Page | Locator, button: string | RegExp, choice: string) {
  const trigger = scope.getByRole("button", { name: button });
  // A click before React takes over the page doesn't open the choices.
  await waitForReact(trigger);
  await trigger.click();
  // The choices open at the end of the page, outside `scope`.
  const page = "page" in scope ? scope.page() : scope;
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("radio", { name: new RegExp(`^${choice}\\b`) }).click();
  await expect(dialog).toBeHidden();
}

/** Opens the birthday row, picks the month and day, and clicks Done. */
export async function setBirthday(scope: Page | Locator, label: string, month: string, day: number) {
  const row = scope.getByRole("button", { name: new RegExp(`^${label}:`) });
  await waitForReact(row);
  await row.click();
  const page = "page" in scope ? scope.page() : scope;
  const dialog = page.getByRole("dialog", { name: label });
  await chooseOption(dialog, "Month", month);
  await chooseOption(dialog, "Day", String(day));
  await dialog.getByRole("button", { name: "Done" }).click();
  await expect(dialog).toBeHidden();
}
