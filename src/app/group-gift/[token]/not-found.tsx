import { DeadLink } from "@/components/invite-card";

// What a group gift's link shows when it opens none.
export default function GroupGiftNotFound() {
  return (
    <DeadLink title="This link doesn't open a group gift">
      Check that you copied the whole link, or ask the person who started it to send it again.
    </DeadLink>
  );
}
