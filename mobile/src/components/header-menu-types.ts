import type { IconName } from "@/components/icon";

export interface HeaderMenuChoice {
  label: string;
  /** Shown next to the label on iPhone. Android menus show text only. */
  icon?: IconName;
  /** Shown in red, for a choice that deletes something. */
  destructive?: boolean;
  onPress: () => void;
}

export interface HeaderMenuProps {
  /** Read by VoiceOver and TalkBack for the "…" button. */
  accessibilityLabel: string;
  /** Shown above the choices where the menu falls back to a sheet (the web preview). */
  title: string;
  choices: HeaderMenuChoice[];
  /** "small" for a "…" at the end of a row in a list, such as a follower. Defaults to "large", for a header. */
  size?: "large" | "small";
  /** The button's icon: "…" by default, or a pencil for a menu of ways to change something. */
  button?: "more" | "edit";
  /** The button's color. Defaults to the tint. */
  color?: string;
}
