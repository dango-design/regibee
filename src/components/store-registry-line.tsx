import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { registryStoreFor, storeListPageFor, type StoreId } from "@/lib/retailers";

/**
 * A quiet line on the owner's item card naming the store registry that gifts
 * bought through the item's link count toward. It uses the guest page's rule
 * (registryStoreFor), so it matches what guests are told. A link that opens
 * the store's whole registry gets a warning instead, since guests have to
 * find the item there. Shows nothing for any other link: PlainLinksNotice and
 * the item dialogs warn about plain links.
 */
export function StoreRegistryLine({
  url,
  linkedStores,
  className,
}: {
  url: string | null;
  /** The stores the owner linked in settings. */
  linkedStores: StoreId[];
  className?: string;
}) {
  const listPage = storeListPageFor(url);
  if (listPage) {
    return (
      <p className={cn("flex items-center gap-1 text-xs text-warning-primary", className)}>
        <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        Link opens the whole {listPage.name} registry
      </p>
    );
  }
  const store = registryStoreFor(url, linkedStores);
  if (!store) return null;
  return (
    <p className={cn("flex items-center gap-1 text-xs text-tertiary", className)}>
      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-success-primary" aria-hidden="true" />
      Counts toward your {store.name} registry
    </p>
  );
}
