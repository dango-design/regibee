"use client";

import { AudienceButton, type AudienceChange } from "@/components/audience-button";
import {
  profileAudienceButtonLabel,
  profileAudienceNote,
  profileAudienceOptions,
  profileAudienceTitle,
} from "@/lib/audience-icons";
import { clampProfileAudience, type ListVisibility, type ProfileAudience } from "@/lib/list-access";

/**
 * Who sees a list on its owner's profile: nobody, friends, followers or
 * everyone. It's one row, "On your profile", with the choice's icon and
 * label on a button that opens the choices. Only a public list can pick
 * everyone, and a private list can't be on a profile, so for that it says so
 * instead of asking.
 *
 * `audience` is the owner's choice. When the list's access doesn't allow it,
 * the field shows and sends the nearest choice that it does allow, and keeps
 * the owner's choice in case they switch the access back.
 *
 * The page decides when to save. On a form, the hidden fields send the
 * choice with it. A page that saves on each pick passes `savesOnChange` and
 * returns the save's promise from `onChange`, and the row shows "Saved".
 */
export function ProfileListingField({
  visibility,
  audience,
  onChange,
  hasShippingAddress = false,
  listTitle = null,
  savesOnChange = false,
}: {
  visibility: ListVisibility;
  audience: ProfileAudience;
  onChange: AudienceChange<ProfileAudience>;
  hasShippingAddress?: boolean;
  /** The list's name, for the choices' title. */
  listTitle?: string | null;
  /** Each pick saves straight away: show "Saved" when `onChange`'s promise resolves. */
  savesOnChange?: boolean;
}) {
  if (visibility === "private") {
    return (
      <div>
        <input type="hidden" name="profileAudience" value="hidden" />
        <input type="hidden" name="listedOnProfile" value="false" />
        <p className="text-sm text-tertiary">Private lists don&apos;t show on your profile.</p>
      </div>
    );
  }

  const shown = clampProfileAudience(audience, visibility);

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <input type="hidden" name="profileAudience" value={shown} />
      {/* Kept for anything that still reads the old field. */}
      <input type="hidden" name="listedOnProfile" value={shown === "hidden" ? "false" : "true"} />
      <p className="text-sm font-medium text-secondary">On your profile</p>
      <AudienceButton<ProfileAudience>
        showLabel
        savesOnChange={savesOnChange}
        value={shown}
        options={profileAudienceOptions(visibility)}
        title={profileAudienceTitle(listTitle)}
        ariaLabel={profileAudienceButtonLabel(listTitle, shown)}
        note={profileAudienceNote(hasShippingAddress)}
        onChange={onChange}
      />
    </div>
  );
}
