import { ProfileAvatar } from "@/components/profile-avatar";
import { cx } from "@/lib/utils/cx";

export interface Face {
  name: string;
  photoUrl?: string | null;
  /** The viewer follows them, so their name opens a profile. Anyone else has a dashed circle. */
  linked: boolean;
}

const SIZES = {
  sm: { face: "size-7", text: "text-[11px] font-semibold", overlap: "-space-x-1.5" },
  md: { face: "size-10", text: "text-sm", overlap: "-space-x-2.5" },
  lg: { face: "size-20", text: "font-display text-2xl font-bold", overlap: "-space-x-5" },
};

/**
 * One person's face, or a couple's overlapping. The name is always beside it,
 * so screen readers skip it. More than three show as three.
 */
export function GiftFaces({ people, size = "md", className }: { people: Face[]; size?: keyof typeof SIZES; className?: string }) {
  const look = SIZES[size];
  return (
    <span aria-hidden="true" className={cx("flex shrink-0", look.overlap, className)}>
      {people.slice(0, 3).map((person, i) => (
        <ProfileAvatar
          key={i}
          name={person.name}
          photoUrl={person.photoUrl}
          className={cx(look.face, people.length > 1 && "ring-2 ring-bg-primary")}
          fallbackClassName={cx(
            look.text,
            person.linked ? "bg-brand-secondary text-brand-secondary" : "border border-dashed border-fg-quaternary bg-secondary text-tertiary",
          )}
        />
      ))}
    </span>
  );
}

/** What a face needs, from a person in the history or one picked in a form. */
export function faceOf(person: { name: string; photoUrl?: string | null; publicId?: string | null }): Face {
  return { name: person.name, photoUrl: person.photoUrl, linked: Boolean(person.publicId) };
}
