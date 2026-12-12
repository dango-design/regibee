import { DeadLink } from "@/components/invite-card";

// What an /e/ link shows when there's no such event: a typo, or an event its
// host deleted. A cancelled event still has its page.
export default function EventNotFound() {
  return (
    <DeadLink title="This link doesn't open an invitation">
      The link may be wrong, or the event may be gone. Ask the host to send it again.
    </DeadLink>
  );
}
