// Choosing a profile photo and saving it, in one go: the Account screen's
// picture, "Your profile", and the line that asks for a photo
// (src/components/photo-ask-line.tsx) all do it the same way.

import { useState } from "react";

import { haptic } from "@/components/ui";
import { errorMessage } from "@/lib/data";
import { useRunPeopleAction } from "@/lib/people-data";
import { pickPhoto, uploadProfilePhoto } from "@/lib/photos";

export function useChangeProfilePhoto() {
  const { run } = useRunPeopleAction();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /** The new photo's URL, or null when the person cancelled or it failed. `publicId` is the account's own. */
  async function change(publicId: string): Promise<string | null> {
    setError(null);
    try {
      const asset = await pickPhoto({ face: true });
      if (!asset) return null;
      setBusy(true);
      const url = await uploadProfilePhoto(publicId, asset);
      // The server checks the photo is in this account's folder, saves it and
      // deletes the photo it replaces.
      await run("profile.setProfilePhoto", url);
      haptic("success");
      return url;
    } catch (e) {
      setError(errorMessage(e));
      return null;
    } finally {
      setBusy(false);
    }
  }

  return { change, busy, error, setError };
}
