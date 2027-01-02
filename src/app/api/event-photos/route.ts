import { NextResponse, type NextRequest } from "next/server";
import { addEventPhoto, type AddPhotoResult } from "@/lib/event-photos-server";
import { MAX_PHOTO_BYTES } from "@/lib/event-photos";

// Adds one photo to an event's album. The browser shrinks it first
// (src/lib/upload-event-photo.ts). A guest sends the token from their link,
// and a host their session. Who may add, and every check on the photo, is in
// addEventPhoto.

export const maxDuration = 60;

const answer = (result: AddPhotoResult, status = 200) => NextResponse.json(result, { status });

export async function POST(request: NextRequest) {
  // A host is known by their cookies, so another site can't post as them.
  const from = request.headers.get("sec-fetch-site");
  if (from && from !== "same-origin") return answer({ error: "Open the invitation to add photos.", stop: true }, 403);
  // Room for the form's other fields around the file.
  if (Number(request.headers.get("content-length") ?? 0) > MAX_PHOTO_BYTES + 10_000) {
    return answer({ error: "That photo is too large." }, 413);
  }
  const form = await request.formData().catch(() => null);
  const slug = form?.get("slug");
  const token = form?.get("token");
  const photo = form?.get("photo");
  if (typeof slug !== "string" || !(photo instanceof File)) return answer({ error: "Choose a photo to add." }, 400);
  if (photo.size > MAX_PHOTO_BYTES) return answer({ error: "That photo is too large." }, 413);
  try {
    return answer(
      await addEventPhoto({
        slug,
        token: typeof token === "string" && token ? token : null,
        bytes: new Uint8Array(await photo.arrayBuffer()),
      }),
    );
  } catch (err) {
    console.error("[event photos] Failed to add a photo:", err);
    return answer({ error: "The photo wasn't added. Try again." }, 500);
  }
}
