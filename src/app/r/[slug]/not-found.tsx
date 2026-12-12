import { DeadLink } from "@/components/invite-card";

// What a /r/ link shows when it doesn't open a list: a typo, a deleted list,
// or a link its owner turned off by getting a new one. It says the same for
// all three, so it never tells anyone a list exists.
export default function ListNotFound() {
  return (
    <DeadLink title="This link doesn't open a list">
      The link may be wrong or out of date. Ask the person who sent it for the current link.
    </DeadLink>
  );
}
