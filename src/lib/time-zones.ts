// The time zones the event form offers, and their names for people. No
// imports, so the phone app can share it (@shared/time-zones, through
// events.ts) and its test runs on plain Node.

/** Common US time zones for the event form, plus whatever the browser is in. */
export const COMMON_TIME_ZONES: { value: string; label: string }[] = [
  { value: "America/New_York", label: "Eastern Time" },
  { value: "America/Chicago", label: "Central Time" },
  { value: "America/Denver", label: "Mountain Time" },
  { value: "America/Phoenix", label: "Arizona" },
  { value: "America/Los_Angeles", label: "Pacific Time" },
  { value: "America/Anchorage", label: "Alaska" },
  { value: "Pacific/Honolulu", label: "Hawaii" },
];

/**
 * A time zone's name for people: "Pacific Time" for a common one, or the
 * city for any other, so "Europe/London" reads "London".
 */
export function timeZoneLabel(zone: string): string {
  const common = COMMON_TIME_ZONES.find((z) => z.value === zone);
  if (common) return common.label;
  return (zone.split("/").pop() ?? zone).replaceAll("_", " ");
}

/** The event form's time zone choices: the common ones, with the event's own first when it isn't one of them. */
export function timeZoneOptions(current: string): { value: string; label: string }[] {
  if (!current || COMMON_TIME_ZONES.some((z) => z.value === current)) return COMMON_TIME_ZONES;
  return [{ value: current, label: timeZoneLabel(current) }, ...COMMON_TIME_ZONES];
}
