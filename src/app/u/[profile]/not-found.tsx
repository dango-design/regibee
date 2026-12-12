import { DeadLink } from "@/components/invite-card";

// What a /u/ link shows when it opens no profile: a typo, a deleted account,
// or someone who blocked the viewer. It says the same for all of them, so
// nobody learns they were blocked.
export default function ProfileNotFound() {
  return (
    <DeadLink title="This link doesn't open a profile">
      The link may be wrong or out of date. Ask the person for their current link.
    </DeadLink>
  );
}
