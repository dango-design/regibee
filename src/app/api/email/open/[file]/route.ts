import { after } from "next/server";
import { guestIdFromPixel } from "@/lib/email-tracking";
import { recordEmailOpen } from "@/lib/email-tracking-server";

export const dynamic = "force-dynamic";

// The 1x1 image at the end of a guest's invitation and reminder emails
// (src/lib/email-tracking.ts). Loading it records the first time the guest's
// email app opened one. A copy to a family person's own address names the
// copy's id instead (src/lib/family-emails.ts). It always answers with the image, so an unknown id
// looks the same as a known one. The address ends in .gif, so the middleware
// skips it and no session is read.
const PIXEL_GIF = Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64");

export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
  const id = guestIdFromPixel((await params).file);
  if (id) after(() => recordEmailOpen(id));
  return new Response(PIXEL_GIF, {
    headers: {
      "Content-Type": "image/gif",
      "Content-Length": String(PIXEL_GIF.length),
      // Each load should reach the server. Proxies such as Gmail's still keep a copy.
      "Cache-Control": "no-store, no-cache, must-revalidate, private",
      "X-Robots-Tag": "noindex",
    },
  });
}
