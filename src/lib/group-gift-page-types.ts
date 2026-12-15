// What a group gift's page (/group-gift/<token>) shows its viewer, as
// src/lib/group-gift-page.ts loads it for the website's page and the phone
// app (src/app/api/app/data). Only types, and only relative imports, so the
// app can share it through its @shared/* path.

import type { GroupGiftView, GroupGiftViewer } from "./group-gifts";

export type GroupGiftPageData =
  /** The viewer manages the list, so the page says it's a surprise and nothing else. */
  | { surprise: true; listSlug: string }
  | { surprise: false; view: GroupGiftView; viewer: GroupGiftViewer };
