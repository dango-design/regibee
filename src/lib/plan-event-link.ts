/**
 * Where "Plan an event" on a list's page goes: the New picker, planning an
 * event for that list. The demo has no New picker, so it opens the full event
 * form. Kept apart from the components so server and client code can call it.
 */
export function planEventHref(registryId: string, basePath = ""): string {
  return basePath ? `${basePath}/dashboard/events/new?registry=${registryId}` : `/dashboard/new?registry=${registryId}`;
}
