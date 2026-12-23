"use client";

import { AccountSettings } from "@/components/account-settings";
import { DEMO_REGISTRY } from "@/lib/demo-data";
import { DEMO_FOLLOWS, DEMO_GIFT_PROFILE, DEMO_ME, demoOk } from "@/lib/demo-people";
import { DEMO_ME_ID, demoEvents } from "@/lib/demo-events";
import { demoOwnRegistries } from "@/lib/demo-registries";
import { listLook } from "@/lib/list-look";
import { useDemoToday } from "../../demo-today";
import { DemoOwnerShell } from "../../_components/demo-shell";
import { demoUpload } from "../../_components/demo-manage-registry";

/** The demo's Account page. Like src/app/(protected)/dashboard/account/page.tsx. */
export default function DemoAccountPage() {
  const today = useDemoToday();

  return (
    <DemoOwnerShell>
      <AccountSettings
        profile={{
          public_id: DEMO_ME.public_id,
          full_name: DEMO_ME.full_name,
          discoverable: DEMO_ME.discoverable,
          findable_by_email: DEMO_ME.findable_by_email,
          email_follow_requests: true,
          show_friends_in_common: true,
        }}
        registries={demoOwnRegistries(today).map((registry) => ({
          id: registry.id,
          title: registry.title,
          is_public: registry.is_public,
          listed_on_profile: registry.listed_on_profile,
          registry_type: registry.registry_type,
          event_type: registry.event_type,
          look: listLook(registry),
          has_shipping_address: Boolean(registry.settings.shipping_address),
        }))}
        follows={DEMO_FOLLOWS}
        saveAction={demoOk}
        listAction={demoOk}
        profileOrderAction={demoOk}
        // The photo stays in the browser. Nothing is uploaded.
        uploadPhoto={demoUpload}
        photoAction={demoOk}
        followActions={{
          approveAction: demoOk,
          removeAction: demoOk,
          cancelAction: demoOk,
          blockAction: demoOk,
          unblockAction: demoOk,
          followAction: demoOk,
        }}
        shippingAddress={DEMO_REGISTRY.settings.shipping_address}
        shippingAddressAction={demoOk}
        giftProfile={DEMO_GIFT_PROFILE}
        giftProfileAction={demoOk}
        birthdayEmails
        birthdayEmailsAction={demoOk}
        planEmails
        planEmailsAction={demoOk}
        deleteAccountActions={{
          // What deleting the demo account would do, if it were real.
          loadSummary: async () => ({
            deleted: demoOwnRegistries(today).map((registry) => ({
              title: registry.title,
              gifts: registry.purchases.filter((purchase) => purchase.status !== "cancelled").length,
            })),
            handedOver: [],
            leaving: [],
            events: demoEvents(today).filter((event) => event.owner_id === DEMO_ME_ID).length,
          }),
          deleteAction: async () => ({
            error: "This is the demo, so there's no account to delete.",
          }),
        }}
        basePath="/demo"
      />
    </DemoOwnerShell>
  );
}
