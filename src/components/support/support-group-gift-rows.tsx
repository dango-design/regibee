// Group gifts as rows on the support pages, each linking to the group gift's
// support page (/support/group-gifts/[id]).

import { GROUP_GIFT_STATUS } from "@/lib/group-gifts";
import { formatPrice } from "@/lib/money";
import type { SupportGroupGift } from "@/lib/support";
import { SupportLinkRow, SupportRows, SupportTag } from "./support-parts";

const TONE: Record<SupportGroupGift["status"], "gray" | "success" | "warning"> = {
  open: "gray",
  bought: "success",
  ended: "warning",
};

export function GroupGiftRows({ gifts, showOrganizer = false }: { gifts: SupportGroupGift[]; showOrganizer?: boolean }) {
  return (
    <SupportRows empty="No group gifts.">
      {gifts.map((gift) => (
        <SupportLinkRow key={gift.id} href={`/support/group-gifts/${gift.id}`}>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-medium text-primary">{gift.itemTitle}</span>
            <SupportTag tone={TONE[gift.status]}>{GROUP_GIFT_STATUS[gift.status]}</SupportTag>
          </div>
          <p className="text-tertiary">
            For {gift.recipientName}
            {showOrganizer && ` · Started by ${gift.organizerName}`} · {formatPrice(gift.pledged)} from{" "}
            {gift.pledgeCount} {gift.pledgeCount === 1 ? "person" : "people"}
            {gift.goal != null && ` of ${formatPrice(gift.goal)}`}
          </p>
        </SupportLinkRow>
      ))}
    </SupportRows>
  );
}
