// A list's Settings: one row for each part, showing what it's set to now,
// like the Account screen. Each row opens its own screen in this folder. The
// website shows the same parts as sections of one page
// (src/components/registry-settings-view.tsx), in the same words.

import { router, type Href } from "expo-router";
import { useState } from "react";

import {
  deletePhrase,
  registryDeletionLines,
  registryHasData,
  type RegistryDeletionSummary,
} from "@shared/delete-confirmation";
import { GIFT_VISIBILITY_TEXT, giftHoldHours, giftVisibility, holdLength, readReservationPrivacy } from "@shared/gifts";
import { someoneElsesProfileWords } from "@shared/gift-profile";
import { LIST_ACCESS, listVisibility } from "@shared/list-access";
import { listNounFor } from "@shared/occasions";
import { parseRetailerRegistries, STORES } from "@shared/retailers";

import { ConfirmDelete } from "@/components/confirm-delete";
import { ACCESS_ICONS } from "@/components/list-access-rows";
import { ListSettingsScreen } from "@/components/list-settings";
import { NavRow } from "@/components/nav-row";
import { Divider, haptic, Section } from "@/components/ui";
import { errorMessage } from "@/lib/data";
import { loadRegistryDeletionSummary, useDeleteList, useManagers } from "@/lib/settings-data";
import type { RegistryDetail } from "@/lib/types";

const INSET = 52;

export default function ListSettingsIndex() {
  return <ListSettingsScreen title="Settings">{(detail) => <SettingsRows detail={detail} />}</ListSettingsScreen>;
}

function SettingsRows({ detail }: { detail: RegistryDetail }) {
  const r = detail.registry;
  const isOwner = detail.role === "owner";
  const settings = (r.settings ?? {}) as Record<string, unknown>;
  const privacy = readReservationPrivacy(r.settings);
  const visibility = listVisibility(r);
  const managers = useManagers(r.id);
  const open = (screen: string) => router.push(`/registry/${r.id}/settings/${screen}` as Href);

  const payments = (settings.payment_methods ?? {}) as { venmo?: string; paypal?: string; zelle?: string };
  const paymentNames = [
    payments.venmo?.trim() ? "Venmo" : "",
    payments.paypal?.trim() ? "PayPal" : "",
    payments.zelle?.trim() ? "Zelle" : "",
  ].filter(Boolean);
  const address = typeof settings.shipping_address === "string" ? settings.shipping_address.trim() : "";
  const stores = parseRetailerRegistries(settings).map((l) => STORES.find((s) => s.id === l.store)?.name ?? l.store);
  const managerCount = managers.data?.managers.length;
  const level = giftVisibility(r.settings);

  return (
    <>
      <Section>
        <NavRow icon="edit" label="Details" detail={r.title} onPress={() => open("details")} />
        <Divider inset={INSET} />
        <NavRow icon={ACCESS_ICONS[visibility]} label="Sharing" detail={LIST_ACCESS[visibility].label} onPress={() => open("sharing")} />
        <Divider inset={INSET} />
        <NavRow
          icon="gift"
          label="Reserved gifts"
          detail={
            level !== "full" && isOwner
              ? level === "hidden"
                ? "Hidden from you"
                : GIFT_VISIBILITY_TEXT.gifted.label
              : `Held ${holdLength(giftHoldHours(settings))}`
          }
          onPress={() => open("reserved")}
        />
        {r.registry_type === "personal" && privacy.for_child ? (
          <>
            <Divider inset={INSET} />
            <NavRow icon="cake" label={someoneElsesProfileWords(r.honoree_names).about} detail="Sizes, likes" onPress={() => open("about")} />
          </>
        ) : null}
      </Section>

      <Section>
        <NavRow
          icon="card"
          label="Payments"
          detail={paymentNames.length > 0 ? paymentNames.join(", ") : "None yet"}
          onPress={() => open("payments")}
        />
        <Divider inset={INSET} />
        <NavRow
          icon="truck"
          label="Shipping address"
          detail={address ? address.split("\n")[0] : "None yet"}
          onPress={() => open("shipping")}
        />
      </Section>

      <Section>
        <NavRow
          icon="folder"
          label="Categories"
          detail={detail.categories.length === 1 ? "1 category" : `${detail.categories.length} categories`}
          onPress={() => open("categories")}
        />
        {r.registry_type === "baby" ? (
          <>
            <Divider inset={INSET} />
            <NavRow
              icon="store"
              label="Store registries"
              detail={stores.length > 0 ? stores.join(", ") : "None linked"}
              onPress={() => open("stores")}
            />
          </>
        ) : null}
        <Divider inset={INSET} />
        <NavRow
          icon="people"
          label="Managers"
          detail={managerCount === undefined ? undefined : managerCount <= 1 ? "Just you" : `${managerCount} managers`}
          onPress={() => open("managers")}
        />
      </Section>

      {isOwner ? <DeleteRow detail={detail} /> : null}
    </>
  );
}

function DeleteRow({ detail }: { detail: RegistryDetail }) {
  const registryId = detail.registry.id;
  const noun = listNounFor(detail.registry.registry_type, detail.registry.event_type);
  const remove = useDeleteList(registryId);
  const [open, setOpen] = useState(false);
  // What deleting does. "unknown" when the server couldn't say: then the
  // dialog asks for the sentence, as it does for a list with items.
  const [summary, setSummary] = useState<RegistryDeletionSummary | "unknown" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function ask() {
    setError(null);
    setSummary(null);
    setOpen(true);
    setSummary(await loadRegistryDeletionSummary(registryId).catch(() => "unknown" as const));
  }

  const lines =
    summary === null
      ? undefined
      : summary === "unknown"
        ? ["Its items and gift funds are deleted, with the gifts guests reserved or gave.", "Its link stops working."]
        : registryDeletionLines(summary);

  return (
    <Section>
      <NavRow icon="trash" label={`Delete ${noun}`} destructive onPress={ask} />
      <ConfirmDelete
        visible={open}
        onClose={() => setOpen(false)}
        title={`Delete this ${noun}?`}
        message="This can't be undone."
        lines={lines}
        loading={summary === null}
        phrase={summary !== null && (summary === "unknown" || registryHasData(summary)) ? deletePhrase("registry") : null}
        confirmLabel={`Delete ${noun}`}
        working={remove.isPending}
        error={error}
        onConfirm={() => {
          setError(null);
          remove.mutate(undefined, {
            onSuccess: () => {
              haptic("success");
              setOpen(false);
              router.dismissTo("/");
            },
            onError: (e) => setError(errorMessage(e)),
          });
        }}
      />
    </Section>
  );
}
