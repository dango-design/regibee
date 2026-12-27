// Which price checks failed in this browser (PriceCheck), so the next visit
// tries the others first. It's kept in the browser because the failure is the
// browser's: another computer may read the same link without trouble.

import type { FailedChecks } from "@/lib/item-details";

const STORAGE_KEY = "regibee_failed_price_checks";
/** As long as a price that was read waits. After that the item takes its usual place again. */
const KEEP_MS = 7 * 24 * 60 * 60 * 1000;

export function loadFailedChecks(): FailedChecks {
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "{}");
    if (typeof saved !== "object" || saved === null) return {};
    const oldest = Date.now() - KEEP_MS;
    return Object.fromEntries(Object.entries(saved).filter(([, at]) => typeof at === "number" && at >= oldest));
  } catch {
    return {};
  }
}

function save(failed: FailedChecks) {
  try {
    if (Object.keys(failed).length === 0) window.localStorage.removeItem(STORAGE_KEY);
    else window.localStorage.setItem(STORAGE_KEY, JSON.stringify(failed));
  } catch {
    // Storage is off or full. The next visit tries them in the usual order.
  }
}

export function rememberFailedCheck(itemId: string) {
  save({ ...loadFailedChecks(), [itemId]: Date.now() });
}

export function forgetFailedCheck(itemId: string) {
  const failed = loadFailedChecks();
  if (!(itemId in failed)) return;
  delete failed[itemId];
  save(failed);
}
