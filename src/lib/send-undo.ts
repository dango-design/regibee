import { UNDO_SECONDS } from "./event-sends.ts";

// How long a send to go now waits on the website, so the host can undo it
// (src/lib/event-sends.ts). The end-to-end tests set it shorter with
// NEXT_PUBLIC_SEND_UNDO_SECONDS, so they don't wait. The phone app uses
// UNDO_SECONDS.
export const SEND_UNDO_SECONDS = Number(process.env.NEXT_PUBLIC_SEND_UNDO_SECONDS) || UNDO_SECONDS;
