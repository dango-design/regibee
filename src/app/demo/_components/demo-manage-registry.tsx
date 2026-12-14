"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Baby,
  ExternalLink,
  ClipboardList,
  Share2,
  Check,
  Plus,
  Trash2,
  Package,
  ArrowLeft,
  MessageSquare,
  Mail,
  ShoppingBag,
  Undo2,
  X,
  FolderOpen,
  Pencil,
  Loader2,
  DollarSign,
  ListChecks,
} from "lucide-react";
import { Link01 } from "@untitledui/icons";
import { RowActionsMenu, type RowAction } from "@/components/row-actions-menu";
import {
  SuggestionInbox,
  type Suggestion,
  type SuggestionHandlers,
} from "@/app/(protected)/dashboard/registry/[registryId]/suggestion-inbox";
import { ItemImage } from "@/components/item-image";
import { ItemImageField } from "@/components/item-image-field";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tag } from "@/components/ui/tag";
import { Card, CardContent } from "@/components/ui/card";
import { Input, InputBase } from "@/components/base/input/input";
import { InputGroup, InputPrefix } from "@/components/base/input/input-group";
import { QuantityField } from "@/components/base/input/quantity-field";
import { Label } from "@/components/base/input/label";
import { TextArea } from "@/components/base/textarea/textarea";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { Select } from "@/components/base/select/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { notFound } from "next/navigation";
import { useDemoToday } from "../demo-today";
import { CategoryNav, type CategoryNavItem } from "@/components/category-nav";
import { getCategorySectionId } from "@/lib/category-section-id";
import { ScrollToTop } from "@/components/scroll-to-top";
import { formatPrice } from "@/lib/money";
import { RegistryTabs } from "@/components/registry-tabs";
import { OwnerListTop } from "@/components/owner-list-top";
import { ListDesigner } from "@/components/list-designer";
import { headerChoice, headerOccasion, listHeader } from "@/lib/list-headers";
import { listDesign, readListDesign } from "@/lib/list-design";
import { listLook } from "@/lib/list-look";
import { listPreview } from "@/lib/list-preview";
import { clampProfileAudience, listVisibility, profileAudience, type ListVisibility, type ProfileAudience } from "@/lib/list-access";
import { CashFundCard } from "@/components/cash-fund-card";
import { PlainLinksNotice } from "@/components/plain-links-notice";
import { ListItemsToolbar } from "@/components/list-items-toolbar";
import { StorePerksCard } from "@/components/store-perks-card";
import { ProgressCircle } from "@/components/ui/progress-circle";
import { getChecklistProgress } from "@/lib/checklist-matching";
import { listKindLabel } from "@/lib/occasions";
import { copyForRegistry } from "@/lib/registry-copy";
import { coveredQuantity, giftActivityFor, giftActivityTag, listProgress, MAX_ITEM_QUANTITY, ownerItemStatus } from "@/lib/gifts";
import { openableLink } from "@/lib/openable-link";
import { parseRetailerRegistries, plainLinksByStore, storesWithRegistryLinks, type RetailerRegistry, type StoreId } from "@/lib/retailers";
import { StoreLinkNotice } from "@/components/store-link-notice";
import { StoreRegistryLine } from "@/components/store-registry-line";
import { buildStorePerks, parseStorePerksState, readyPerkCount } from "@/lib/store-perks";
import { demoEventsForRegistry } from "@/lib/demo-events";
import { DEMO_ME } from "@/lib/demo-people";
import {
  demoRegistryPath,
  findDemoRegistry,
  type DemoCashFund,
  type DemoItem,
} from "@/lib/demo-registries";
import { DemoOwnerShell } from "./demo-shell";

interface DemoPurchase {
  id: string;
  registry_item_id: string | null;
  cash_fund_id: string | null;
  buyer_name: string;
  buyer_email: string;
  quantity: number;
  amount: number | null;
  status: string;
  message: string | null;
  created_at: string;
  item_title: string;
}

// The demo saves nothing, so an "uploaded" photo is a URL to the file in this
// browser tab. It lasts until the page reloads.
export const demoUpload = async (file: File) => ({ url: URL.createObjectURL(file) });

function DemoAddItemDialog({
  categories,
  onAdd,
}: {
  categories: { id: string; name: string }[];
  onAdd: (item: DemoItem) => void;
}) {
  const [open, setOpen] = useState(false);
  const [scraping, setScraping] = useState(false);
  const [scrapeStatus, setScrapeStatus] = useState("");
  const [openToUsed, setOpenToUsed] = useState(false);
  const [imageUrl, setImageUrl] = useState("");
  const urlRef = React.useRef<HTMLInputElement>(null);
  const titleRef = React.useRef<HTMLInputElement>(null);
  const priceRef = React.useRef<HTMLInputElement>(null);

  const handleDemoScrape = async (url: string) => {
    if (!url || scraping) return;
    try { new URL(url); } catch { return; }

    setScraping(true);
    setScrapeStatus("");

    // Simulate network delay
    await new Promise((r) => setTimeout(r, 1200));

    const mockData = {
      title: "4moms MamaRoo Multi-Motion Baby Swing",
      price: "219.99",
      imageUrl: "https://images.unsplash.com/photo-1555252333-9f8e92e65df9?w=300&h=300&fit=crop",
    };

    const filled: string[] = [];
    if (titleRef.current && !titleRef.current.value) {
      titleRef.current.value = mockData.title;
      filled.push("title");
    }
    if (priceRef.current && !priceRef.current.value) {
      priceRef.current.value = mockData.price;
      filled.push("price");
    }
    if (!imageUrl) {
      setImageUrl(mockData.imageUrl);
      filled.push("image");
    }

    setScrapeStatus(
      filled.length > 0
        ? `Auto-filled ${filled.join(", ")}`
        : "No new data found to fill"
    );
    setScraping(false);
  };

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const formData = new FormData(form);

    const newItem: DemoItem = {
      id: `item-${Date.now()}`,
      title: formData.get("title") as string,
      category_id: formData.get("categoryId") as string,
      external_url: (formData.get("externalUrl") as string) || null,
      image_url: (formData.get("imageUrl") as string) || null,
      price: formData.get("price")
        ? parseFloat(formData.get("price") as string)
        : null,
      quantity_needed: parseInt(
        (formData.get("quantityNeeded") as string) || "1"
      ),
      quantity_fulfilled: 0,
      is_essential: formData.get("isEssential") === "true",
      is_parent_purchased: false,
      is_open_to_used: false,
      minimum_condition: null,
      notes: (formData.get("notes") as string) || null,
      sort_order: 0,
    };

    onAdd(newItem);
    setOpen(false);
    setScrapeStatus("");
    setImageUrl("");
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { setOpen(v); if (!v) { setScrapeStatus(""); setOpenToUsed(false); setImageUrl(""); } }}>
      <DialogTrigger asChild>
        <Button>
          <span className="inline-flex items-center gap-1.5">
            <Plus className="h-4 w-4 shrink-0" />
            Add item
          </span>
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg" showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>Add an item</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Step 1 — URL hero */}
          <div className="rounded-xl border border-brand-200 dark:border-brand-800 bg-brand-primary p-4 space-y-2">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-brand-solid text-xs font-semibold text-primary_on-brand">
                1
              </span>
              <Label className="!text-sm !font-semibold !text-primary">
                Paste a product link
              </Label>
            </div>
            <div className="flex items-stretch gap-2 pl-8">
              <InputGroup
                leadingAddon={<InputPrefix>http://</InputPrefix>}
                className="flex-1"
              >
                <InputBase
                  ref={urlRef}
                  name="externalUrl"
                  type="url"
                  placeholder="www.target.com/..."
                  onBlur={(e) => handleDemoScrape((e.target as HTMLInputElement).value)}
                />
              </InputGroup>
              <Button
                type="button"
                disabled={scraping}
                onClick={() => {
                  if (urlRef.current?.value) handleDemoScrape(urlRef.current.value);
                }}
              >
                <span className="inline-flex items-center gap-1.5">
                  {scraping ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Link01 className="h-4 w-4" />
                  )}
                  {scraping ? "Fetching…" : "Fetch"}
                </span>
              </Button>
            </div>
            {scrapeStatus && (
              <p className={`text-xs pl-8 text-brand-tertiary`}>{scrapeStatus}</p>
            )}
          </div>

          {/* Step 2 — details */}
          <div className="flex items-center gap-2 pt-1">
            <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-secondary text-xs font-semibold text-tertiary">
              2
            </span>
            <span className="text-sm font-semibold text-primary">
              Confirm the details
            </span>
            <span className="ml-auto text-xs text-tertiary">
              or fill in manually
            </span>
          </div>

          <Input
            ref={titleRef}
            label="Item name"
            name="title"
            placeholder="e.g., Convertible Crib"
            isRequired
          />

          <Checkbox
            name="isEssential"
            value="true"
            label="Most wanted"
          />

          <Select
            name="categoryId"
            label="Category"
            defaultSelectedKey={categories[0]?.id}
            placeholder="No category"
            items={categories.map((cat) => ({ id: cat.id, label: cat.name }))}
          >
            {(item) => <Select.Item id={item.id} label={item.label} />}
          </Select>

          <ItemImageField value={imageUrl} onChange={setImageUrl} upload={demoUpload} />

          <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-4">
            <InputGroup
              label="Price (optional)"
            >
              <InputBase
                ref={priceRef}
                icon={DollarSign}
                name="price"
                type="number"
                step="0.01"
                min={0}
                placeholder="0.00"
              />
            </InputGroup>
            <QuantityField label="Quantity" name="quantityNeeded" max={MAX_ITEM_QUANTITY} defaultValue={1} />
          </div>

          <Checkbox
            name="isOpenToUsed"
            value="true"
            isSelected={openToUsed}
            onChange={setOpenToUsed}
            label="Open to hand-me-downs"
          />
          {openToUsed && (
            <div className="pl-6">
              <Select
                name="minimumCondition"
                label="Minimum condition"
                defaultSelectedKey="like-new"
                items={[
                  { id: "like-new", label: "Like new" },
                  { id: "very-good", label: "Very good" },
                  { id: "good", label: "Good" },
                  { id: "acceptable", label: "Acceptable" },
                ]}
              >
                {(item) => <Select.Item id={item.id} label={item.label} />}
              </Select>
            </div>
          )}

          <TextArea
            label="Note for guests (optional)"
            name="notes"
            placeholder="Size, color, or anything else that helps"
            rows={3}
          />

          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit">Add item</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function DemoEditItemDialog({
  item,
  categories,
  registryId,
  linkedRegistries,
  storesWithRegistryLinks,
  open,
  onOpenChange,
  onSave,
  onDelete,
}: {
  item: DemoItem;
  categories: { id: string; name: string }[];
  registryId: string;
  /** The list's store registries. Left out on lists without them, which show no notice. */
  linkedRegistries?: RetailerRegistry[];
  storesWithRegistryLinks: StoreId[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSave: (item: DemoItem) => void;
  onDelete: (id: string) => void;
}) {
  const [scraping, setScraping] = useState(false);
  const [scrapeStatus, setScrapeStatus] = useState("");
  const [openToUsed, setOpenToUsed] = useState(false);
  const [imageUrl, setImageUrl] = useState(item.image_url || "");
  const [externalUrl, setExternalUrl] = useState(item.external_url || "");
  const openUrl = openableLink(externalUrl);
  const urlRef = React.useRef<HTMLInputElement>(null);
  const titleRef = React.useRef<HTMLInputElement>(null);
  const priceRef = React.useRef<HTMLInputElement>(null);

  const handleDemoScrape = async (url: string) => {
    if (!url || scraping) return;
    try { new URL(url); } catch { return; }

    setScraping(true);
    setScrapeStatus("");

    await new Promise((r) => setTimeout(r, 1200));

    const mockData = {
      title: "4moms MamaRoo Multi-Motion Baby Swing",
      price: "219.99",
      imageUrl: "https://images.unsplash.com/photo-1555252333-9f8e92e65df9?w=300&h=300&fit=crop",
    };

    const filled: string[] = [];
    if (titleRef.current && !titleRef.current.value) {
      titleRef.current.value = mockData.title;
      filled.push("title");
    }
    if (priceRef.current && !priceRef.current.value) {
      priceRef.current.value = mockData.price;
      filled.push("price");
    }
    if (!imageUrl) {
      setImageUrl(mockData.imageUrl);
      filled.push("image");
    }

    setScrapeStatus(
      filled.length > 0
        ? `Auto-filled ${filled.join(", ")}`
        : "No new data found to fill"
    );
    setScraping(false);
  };

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const formData = new FormData(form);

    const updatedItem: DemoItem = {
      ...item,
      title: formData.get("title") as string,
      category_id: formData.get("categoryId") as string,
      external_url: (formData.get("externalUrl") as string) || null,
      image_url: (formData.get("imageUrl") as string) || null,
      price: formData.get("price")
        ? parseFloat(formData.get("price") as string)
        : null,
      quantity_needed: parseInt(
        (formData.get("quantityNeeded") as string) || "1"
      ),
      is_essential: formData.get("isEssential") === "true",
      notes: (formData.get("notes") as string) || null,
    };

    onSave(updatedItem);
    onOpenChange(false);
  };

  const handleRemove = () => {
    onDelete(item.id);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { onOpenChange(v); if (!v) { setScrapeStatus(""); setOpenToUsed(false); setImageUrl(item.image_url || ""); } }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg" showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>Edit item</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label>Product URL</Label>
            <div className="flex items-center gap-4">
              <InputGroup
                leadingAddon={<InputPrefix>http://</InputPrefix>}
                className="flex-1"
                value={externalUrl}
                onChange={setExternalUrl}
              >
                <InputBase
                  ref={urlRef}
                  name="externalUrl"
                  type="url"
                  placeholder="www.target.com/..."
                  onBlur={(e) => handleDemoScrape((e.target as HTMLInputElement).value)}
                />
              </InputGroup>
              <Button
                type="button"
                variant="ghost"
                size="icon-lg"
                disabled={scraping}
                onClick={() => {
                  if (urlRef.current?.value) handleDemoScrape(urlRef.current.value);
                }}
                title="Fetch product details"
              >
                {scraping ? (
                  <Loader2 className="h-6 w-6 animate-spin" />
                ) : (
                  <Link01 className="h-6 w-6" />
                )}
              </Button>
              {openUrl && (
                <Button variant="ghost" size="icon-lg" asChild>
                  <a href={openUrl} target="_blank" rel="noopener noreferrer" aria-label="Open link in a new tab">
                    <ExternalLink aria-hidden="true" className="h-6 w-6" />
                  </a>
                </Button>
              )}
            </div>
            {linkedRegistries && (
              <StoreLinkNotice
                url={externalUrl}
                registryId={registryId}
                linkedRegistries={linkedRegistries}
                storesWithRegistryLinks={storesWithRegistryLinks}
                basePath="/demo"
              />
            )}
            {scrapeStatus && (
              <p className="text-xs text-tertiary">{scrapeStatus}</p>
            )}
          </div>

          <Input
            ref={titleRef}
            label="Item name"
            name="title"
            placeholder="e.g., Convertible Crib"
            defaultValue={item.title}
            isRequired
          />

          <Checkbox
            name="isEssential"
            value="true"
            defaultSelected={item.is_essential}
            label="Most wanted"
          />

          <Select
            name="categoryId"
            label="Category"
            defaultSelectedKey={item.category_id ?? undefined}
            placeholder="No category"
            items={categories.map((cat) => ({ id: cat.id, label: cat.name }))}
          >
            {(item) => <Select.Item id={item.id} label={item.label} />}
          </Select>

          <ItemImageField value={imageUrl} onChange={setImageUrl} upload={demoUpload} />

          <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-4">
            <InputGroup
              label="Price (optional)"
            >
              <InputBase
                ref={priceRef}
                icon={DollarSign}
                name="price"
                type="number"
                step="0.01"
                min={0}
                placeholder="0.00"
                defaultValue={item.price?.toString() || ""}
              />
            </InputGroup>
            <QuantityField
              label="Quantity"
              name="quantityNeeded"
              max={Math.max(MAX_ITEM_QUANTITY, item.quantity_needed)}
              defaultValue={item.quantity_needed}
            />
          </div>

          <Checkbox
            name="isOpenToUsed"
            value="true"
            isSelected={openToUsed}
            onChange={setOpenToUsed}
            label="Open to hand-me-downs"
          />
          {openToUsed && (
            <div className="pl-6">
              <Select
                name="minimumCondition"
                label="Minimum condition"
                defaultSelectedKey="like-new"
                items={[
                  { id: "like-new", label: "Like new" },
                  { id: "very-good", label: "Very good" },
                  { id: "good", label: "Good" },
                  { id: "acceptable", label: "Acceptable" },
                ]}
              >
                {(item) => <Select.Item id={item.id} label={item.label} />}
              </Select>
            </div>
          )}

          <TextArea
            label="Note for guests (optional)"
            name="notes"
            placeholder="Size, color, or anything else that helps"
            defaultValue={item.notes || ""}
            rows={3}
          />

          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive-outline"
              onClick={handleRemove}
            >
              Remove item
            </Button>
            <Button type="submit">Save changes</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function DemoItemCard({
  item,
  categoryName,
  onToggleParentPurchased,
  onClick,
  selfPurchaseButton,
  selfPurchasedOwnerTag,
  linkedStores,
  purchases,
}: {
  item: DemoItem;
  categoryName?: string;
  onToggleParentPurchased: (id: string) => void;
  onClick: () => void;
  /** "Mark as already bought", or the list's own wording. */
  selfPurchaseButton: string;
  /** "Bought early" or "Purchased by you": the list's own wording. */
  selfPurchasedOwnerTag: string;
  /** The stores the owner linked, for baby registries. Unset hides the store registry line. */
  linkedStores?: StoreId[];
  /** This item's demo gifts. */
  purchases: DemoPurchase[];
}) {
  const isFulfilled = item.quantity_fulfilled >= item.quantity_needed;
  // The same words as the real item card and the app (src/lib/gifts.ts).
  const status = ownerItemStatus(item, purchases, selfPurchasedOwnerTag);
  const ownerActions: RowAction[] = [
    ...(item.external_url ? [{ id: "shop", label: "Shop", icon: ExternalLink }] : []),
    ...(item.is_parent_purchased
      ? [{ id: "unbought", label: "Mark as unpurchased", icon: Undo2 }]
      : !isFulfilled
        ? [{ id: "bought", label: selfPurchaseButton, icon: ShoppingBag }]
        : []),
  ];

  return (
    <Card
      className={`py-0 gap-0 rounded-2xl cursor-pointer transition hover:shadow-md motion-safe:hover:-translate-y-0.5 ${
        item.is_parent_purchased ? "bg-secondary" : ""
      }`}
      onClick={onClick}
    >
      <CardContent className="flex h-full flex-col justify-between gap-4 p-4">
        <div className="flex gap-3">
          {/* A fulfilled item fades its image, not the whole card, so its text keeps 4.5:1 contrast. */}
          <div className={`relative size-[106px] shrink-0 ${isFulfilled && !item.is_parent_purchased ? "opacity-60" : ""}`}>
            {item.image_url ? (
              <div className="flex size-[106px] items-center justify-center rounded-[10px] bg-tertiary">
                <img
                  src={item.image_url}
                  alt={item.title}
                  className="size-[106px] rounded-[10px] object-cover"
                />
              </div>
            ) : (
              <ItemImage
                imageUrl={null}
                title={item.title}
                categoryName={categoryName}
                size="md"
                className="!size-[106px] !rounded-[10px]"
              />
            )}
          </div>

          <div className="flex-1 min-w-0 flex flex-col gap-2">
            {/* The badge sits beside the title when both fit, and wraps under
                it when they don't. It shortens only on a line of its own. */}
            <div className="flex min-h-6 flex-wrap items-center justify-between gap-x-2 gap-y-1">
              <h3 className="text-sm font-medium min-w-0 break-words">{item.title}</h3>
              {status.tag && (
                <div className="h-6 min-w-0 max-w-full">
                  <Tag variant={status.tag.kind} className="max-w-full overflow-hidden text-ellipsis block">
                    {status.tag.label}
                  </Tag>
                </div>
              )}
            </div>

            {item.is_essential && (
              <div className="flex gap-2.5 flex-wrap">
                <Tag variant="most-wanted">Most wanted</Tag>
              </div>
            )}

            <div className="flex items-center gap-2.5">
              {item.price && (
                <span className="text-sm font-semibold">
                  {formatPrice(item.price)}
                </span>
              )}
              {status.quantity && <span className="text-xs">{status.quantity}</span>}
            </div>

            {linkedStores && !item.is_parent_purchased && (
              <StoreRegistryLine url={item.external_url} linkedStores={linkedStores} />
            )}

            {item.notes && (
              <p className="text-sm whitespace-pre-line line-clamp-2">{item.notes}</p>
            )}
          </div>
        </div>

        {/* As on the real item card: the store link and "bought it myself"
            are in a "…" menu. */}
        {ownerActions.length > 0 && (
          <div className="flex items-center justify-end gap-2" onClick={(e) => e.stopPropagation()}>
            <RowActionsMenu
              label={`More actions for ${item.title}`}
              actions={ownerActions}
              onAction={(id) => {
                if (id === "shop") window.open(item.external_url!, "_blank", "noopener,noreferrer");
                else onToggleParentPurchased(item.id);
              }}
            />
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function DemoCategoryManager({
  categories,
  onAdd,
  onRename,
  onDelete,
  open,
  onOpenChange,
}: {
  categories: { id: string; name: string; sort_order: number }[];
  onAdd: (name: string) => void;
  onRename: (id: string, name: string) => void;
  onDelete: (id: string) => void;
  /** Opens the sheet from outside, with no button of its own. Pass with onOpenChange. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [newName, setNewName] = useState("");

  const handleCreate = () => {
    if (!newName.trim()) return;
    onAdd(newName.trim());
    setNewName("");
  };

  const handleUpdate = (id: string) => {
    if (!editName.trim()) return;
    onRename(id, editName.trim());
    setEditingId(null);
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      {open === undefined && (
        <SheetTrigger asChild>
          <Button variant="outline">
            <span className="inline-flex items-center gap-1.5">
              <FolderOpen className="h-4 w-4 shrink-0" />
              Categories
            </span>
          </Button>
        </SheetTrigger>
      )}
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Manage Categories</SheetTitle>
        </SheetHeader>

        <div className="mt-6 space-y-3">
          {categories.map((cat) => (
            <div key={cat.id} className="flex items-center gap-2">
              {editingId === cat.id ? (
                <>
                  <Input
                    value={editName}
                    onChange={(val) => setEditName(val)}
                    className="flex-1"
                    onKeyDown={(e) => {
                      if (e.key === "Enter") handleUpdate(cat.id);
                      if (e.key === "Escape") setEditingId(null);
                    }}
                    autoFocus
                  />
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => handleUpdate(cat.id)}
                  >
                    <Check className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setEditingId(null)}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </>
              ) : (
                <>
                  <span className="flex-1 text-sm">{cat.name}</span>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => {
                      setEditingId(cat.id);
                      setEditName(cat.name);
                    }}
                  >
                    <Pencil className="h-3 w-3" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => onDelete(cat.id)}
                    className="text-error-primary hover:text-error-primary"
                  >
                    <Trash2 className="h-3 w-3" />
                  </Button>
                </>
              )}
            </div>
          ))}

          <div className="flex items-center gap-2 pt-4 border-t">
            <Input
              value={newName}
              onChange={(val) => setNewName(val)}
              placeholder="New category name"
              className="flex-1"
              onKeyDown={(e) => {
                if (e.key === "Enter") handleCreate();
              }}
            />
            <Button
              variant="outline"
              size="icon"
              onClick={handleCreate}
              disabled={!newName.trim()}
            >
              <Plus className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}


function DemoGiftActivity({ purchases, items }: { purchases: DemoPurchase[]; items: DemoItem[] }) {
  return (
    <>
      <div className="mb-6">
        <h2 className="text-xl font-semibold">Gift Activity</h2>
      </div>

      <div className="space-y-3">
        {[...purchases]
          .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
          .map((purchase) => {
            const isCancelled = purchase.status === "cancelled";
            const item = items.find((i) => i.id === purchase.registry_item_id);
            const isParentPurchased = item?.is_parent_purchased ?? false;
            const tag = giftActivityTag(purchase, isParentPurchased);
            const tagType = tag.kind;
            const displayAmount = purchase.cash_fund_id ? purchase.amount : item?.price;
            return (
              <Card key={purchase.id} className={`py-0 ${isCancelled ? "opacity-50" : ""}`}>
                <CardContent className="p-4">
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center gap-4">
                      <span className="flex-1 min-w-0 text-sm font-medium text-secondary">{purchase.buyer_name}</span>
                      <div className="flex-1 min-w-0">
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                            tagType === "cancelled"
                              ? "bg-error-primary/10 border-error-primary/20 text-error-primary"
                              : tagType === "contribution"
                                ? "bg-mint-500 border-mint-500 text-gray-900"
                                : tagType === "covered"
                                  ? "bg-mint-200 dark:bg-mint-500/20 border-mint-200 dark:border-mint-800 text-primary"
                                  : "bg-sunshine-100 dark:bg-sunshine-400/15 border-sunshine-100 dark:border-sunshine-900 text-primary"
                          }`}
                        >
                          {tag.label}
                        </span>
                      </div>
                      <div className="flex-1 min-w-0">
                        <span className="text-xs text-secondary">
                          {giftActivityFor(purchase, purchase.item_title)}
                        </span>
                      </div>
                      <div className="flex-1 min-w-0">
                        <span className="text-sm font-semibold text-secondary">
                          {displayAmount != null ? formatPrice(Number(displayAmount)) : ""}
                        </span>
                      </div>
                      <div className="flex-1 min-w-0">
                        <span className="text-xs text-secondary">{purchase.buyer_email}</span>
                      </div>
                      <div className="flex-1 min-w-0 text-right">
                        <span className="text-xs text-secondary">
                          {new Date(purchase.created_at).toLocaleDateString("en-US", {
                            month: "short",
                            day: "numeric",
                            year: "numeric",
                            // The demo makes these times in UTC. Show them in UTC too, so the server and
                            // the browser print the same day.
                            timeZone: "UTC",
                          })}
                        </span>
                      </div>
                    </div>
                    {purchase.message && (
                      <p className="text-sm text-secondary whitespace-pre-line">{purchase.message}</p>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
      </div>
    </>
  );
}

/** The cash fund server actions, done to the page's list of funds instead. */
const demoFundActions = (setFunds: React.Dispatch<React.SetStateAction<DemoCashFund[]>>) => ({
  add: async (_registryId: string, formData: FormData) => {
    const goal = Number(formData.get("goalAmount"));
    setFunds((prev) => [
      ...prev,
      {
        id: `fund-${Date.now()}`,
        title: String(formData.get("title") || "New fund"),
        description: (formData.get("description") as string) || null,
        goal_amount: goal > 0 ? goal : null,
        current_amount: 0,
      },
    ]);
    return { success: true };
  },
  update: async (fundId: string, _registryId: string, formData: FormData) => {
    const goal = Number(formData.get("goalAmount"));
    setFunds((prev) =>
      prev.map((f) =>
        f.id === fundId
          ? {
              ...f,
              title: String(formData.get("title") || f.title),
              description: (formData.get("description") as string) || null,
              goal_amount: goal > 0 ? goal : null,
            }
          : f,
      ),
    );
    return { success: true };
  },
  remove: async (fundId: string) => {
    setFunds((prev) => prev.filter((f) => f.id !== fundId));
    return { success: true };
  },
});

/**
 * One of Remi & Max's registries, as they manage it. Like
 * src/app/(protected)/dashboard/registry/[registryId]/page.tsx, with every
 * change kept in this page's state.
 */
export function DemoManageRegistry({ registryId }: { registryId: string }) {
  const today = useDemoToday();
  const registry = findDemoRegistry(today, { id: registryId });
  if (!registry || registry.owner.public_id !== DEMO_ME.public_id) notFound();
  const [items, setItems] = useState<DemoItem[]>(registry.items);
  const [categories, setCategories] = useState(registry.categories);
  const [categoriesOpen, setCategoriesOpen] = useState(false);
  const [funds, setFunds] = useState(registry.cashFunds);
  const [purchases] = useState<DemoPurchase[]>(registry.purchases);
  const [editingItem, setEditingItem] = useState<DemoItem | null>(null);
  const [suggestions, setSuggestions] = useState<Suggestion[]>(registry.suggestions);

  const copy = copyForRegistry(registry);
  const fundActions = demoFundActions(setFunds);
  const publicPath = demoRegistryPath(registry);
  // Unlinking someone else's event takes it off this page until you leave.
  const [linkedEvents, setLinkedEvents] = useState(() => demoEventsForRegistry(today, registry.id));
  const unlinkEvent = async (eventId: string) => {
    setLinkedEvents((current) => current.filter((e) => e.id !== eventId));
    return { error: null };
  };
  // Dismissing the "Planning a party?" prompt lasts until you leave, like the
  // rest of the demo.
  const [eventPromptDismissed, setEventPromptDismissed] = useState(false);
  const dismissEventPrompt = async () => {
    setEventPromptDismissed(true);
    return { error: null };
  };

  // A new design lasts until you leave too, and so does a photo, which never
  // leaves this browser.
  const [design, setDesign] = useState(() => listDesign(registry.settings));
  const saveDesign = async (_registryId: string, choice: Record<string, unknown>) => {
    setDesign(readListDesign(choice));
    return { error: null };
  };
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const savePhoto = async (_registryId: string, file: File | null) => {
    setPhotoUrl(file ? URL.createObjectURL(file) : null);
    return { error: null };
  };

  // Sharing changes from the Share panel last until you leave too.
  const [access, setAccess] = useState(() => ({
    visibility: listVisibility(registry),
    audience: profileAudience(registry),
  }));
  const saveSharing = async (
    _registryId: string,
    change: { visibility: ListVisibility; profileAudience?: ProfileAudience },
  ) => {
    const visibility = change.visibility;
    const audience = change.profileAudience ?? (visibility === "private" ? "hidden" : access.audience);
    const saved = { visibility, audience: clampProfileAudience(audience, visibility) };
    setAccess(saved);
    return { error: null, ...saved };
  };

  const handleAddItem = (item: DemoItem) => {
    setItems((prev) => [...prev, item]);
  };

  const handleUpdateItem = (updatedItem: DemoItem) => {
    setItems((prev) => prev.map((item) => (item.id === updatedItem.id ? updatedItem : item)));
  };

  const handleDeleteItem = (id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  };

  const handleToggleParentPurchased = (id: string) => {
    setItems((prev) =>
      prev.map((item) =>
        item.id === id
          ? {
              ...item,
              is_parent_purchased: !item.is_parent_purchased,
              quantity_fulfilled: !item.is_parent_purchased ? item.quantity_needed : 0,
            }
          : item
      )
    );
  };

  const handleAddCategory = (name: string) => {
    setCategories((prev) => [...prev, { id: `cat-${Date.now()}`, name, sort_order: prev.length }]);
  };

  const handleRenameCategory = (id: string, name: string) => {
    setCategories((prev) => prev.map((cat) => (cat.id === id ? { ...cat, name } : cat)));
  };

  const handleDeleteCategory = (id: string) => {
    setCategories((prev) => prev.filter((cat) => cat.id !== id));
  };

  // The inbox's buttons, done to the page's list of suggestions instead.
  const suggestionHandlers: SuggestionHandlers = {
    add: async (suggestion) => handleAddSuggestion(suggestion),
    acceptOffering: async (suggestion) => setSuggestionStatus(suggestion.id, "accepted"),
    decline: async (suggestion) => setSuggestionStatus(suggestion.id, "declined"),
    remove: async (suggestion) => {
      setSuggestions((prev) => prev.filter((s) => s.id !== suggestion.id));
      return {};
    },
  };

  const setSuggestionStatus = (id: string, status: Suggestion["status"]) => {
    setSuggestions((prev) => prev.map((s) => (s.id === id ? { ...s, status } : s)));
  };

  const handleAddSuggestion = (suggestion: Suggestion) => {
    const newItem: DemoItem = {
      id: `item-${Date.now()}`,
      title: suggestion.title,
      category_id: categories[0]?.id ?? null,
      external_url: suggestion.external_url,
      image_url: null,
      price: suggestion.price,
      quantity_needed: 1,
      quantity_fulfilled: 0,
      is_essential: false,
      is_parent_purchased: false,
      is_open_to_used: false,
      minimum_condition: null,
      notes: suggestion.notes,
      sort_order: items.length,
    };
    setItems((prev) => [...prev, newItem]);
    setSuggestionStatus(suggestion.id, "added");
  };

  const totalItems = items.length;
  const progress = listProgress(items, (i) => coveredQuantity(purchases.filter((p) => p.registry_item_id === i.id)));
  const checklistProgress = getChecklistProgress(items.map((i) => ({ id: i.id, kind: "item" as const, title: i.title })));

  // Group items by category
  const itemsByCategory = new Map<string | null, DemoItem[]>();
  for (const item of items) {
    if (!itemsByCategory.has(item.category_id)) itemsByCategory.set(item.category_id, []);
    itemsByCategory.get(item.category_id)!.push(item);
  }
  const uncategorized = items.filter(
    (i) => i.category_id === null || !categories.some((c) => c.id === i.category_id)
  );

  // Build navigation items for category sidebar
  const navItems: CategoryNavItem[] = [];
  if (funds.length > 0) navItems.push({ id: "gift-funds", name: "Gift Funds", count: funds.length });
  for (const category of categories) {
    const categoryItems = itemsByCategory.get(category.id) || [];
    if (categoryItems.length > 0) {
      navItems.push({ id: getCategorySectionId(category.id), name: category.name, count: categoryItems.length });
    }
  }
  if (uncategorized.length > 0) {
    navItems.push({ id: getCategorySectionId(null), name: "Other", count: uncategorized.length });
  }

  // Store registries, for baby registries: the reminder about plain store
  // links, and the Store perks tab. Like the real page.
  const linkedRegistries = registry.registry_type === "baby" ? parseRetailerRegistries(registry.settings) : [];
  const plainLinkGroups = [...plainLinksByStore(items, linkedRegistries.map((r) => r.store))].map(
    ([storeId, storeItems]) => ({ storeId, items: storeItems.map((i) => ({ id: i.id, title: i.title })) })
  );
  const perkRows =
    linkedRegistries.length > 0
      ? buildStorePerks({
          items,
          purchases,
          linkedRegistries,
          dueDate: registry.event_date,
          today,
          state: parseStorePerksState(registry.settings),
        })
      : [];

  const activePurchasesByFund = (fundId: string) =>
    purchases
      .filter((p) => p.cash_fund_id === fundId)
      .map((p) => ({ ...p, registry_items: null }));

  const pendingSuggestions = suggestions.filter((s) => s.status === "pending");

  const itemCard = (item: DemoItem, categoryName?: string) => (
    <DemoItemCard
      key={item.id}
      item={item}
      categoryName={categoryName}
      onToggleParentPurchased={handleToggleParentPurchased}
      onClick={() => setEditingItem(item)}
      selfPurchaseButton={copy.selfPurchaseButton}
      selfPurchasedOwnerTag={copy.selfPurchasedOwnerTag}
      linkedStores={registry.registry_type === "baby" ? linkedRegistries.map((r) => r.store) : undefined}
      purchases={purchases.filter((p) => p.registry_item_id === item.id)}
    />
  );

  return (
    <DemoOwnerShell>
      {/* Matches src/app/(protected)/dashboard/registry/[registryId]/page.tsx. */}
      <OwnerListTop
        registryId={registry.id}
        title={registry.title}
        occasion={listKindLabel(registry.registry_type, registry.event_type)}
        itemCount={totalItems}
        photoUrl={photoUrl}
        header={listHeader(headerChoice(registry.settings))}
        design={design}
        customize={
          <ListDesigner
            registryId={registry.id}
            design={design}
            header={headerChoice(registry.settings)}
            photoUrl={photoUrl}
            occasion={headerOccasion(registry.registry_type, registry.event_type)}
            icon={listLook(registry).icon}
            list={listPreview({
              title: registry.title,
              kind: listKindLabel(registry.registry_type, registry.event_type),
              isBaby: registry.registry_type === "baby",
              eventDate: registry.event_date,
              description: registry.description,
              ownerName: registry.listed_on_profile ? registry.owner.full_name : null,
              names: registry.honoree_names,
              items,
              categories: registry.categories,
              fulfilledItems: progress?.gifted ?? 0,
            })}
            saveAction={saveDesign}
            savePhoto={savePhoto}
          />
        }
        dateLabel={
          registry.event_date
            ? `${copy.eventDateLabel}: ${new Date(`${registry.event_date}T00:00:00`).toLocaleDateString("en-US", {
                month: "long",
                day: "numeric",
                year: "numeric",
              })}`
            : null
        }
        access={{
          ...access,
          href: `/demo/dashboard/registry/${registry.id}/settings`,
        }}
        sharePath={publicPath}
        links={{
          preview: publicPath,
          settings: `/demo/dashboard/registry/${registry.id}/settings`,
          plan:
            eventPromptDismissed || linkedEvents.length > 0 ? `/demo/dashboard/events/new?registry=${registry.id}` : null,
        }}
        progress={progress}
        boughtLabel={copy.selfPurchasedProgress}
        events={linkedEvents}
        planPrompt={!eventPromptDismissed}
        checklist={
          copy.checklistAvailable
            ? { ...checklistProgress, href: `/demo/dashboard/registry/${registry.id}/checklist` }
            : null
        }
        note={{ text: registry.description ?? null }}
        basePath="/demo"
        unlinkAction={unlinkEvent}
        dismissAction={dismissEventPrompt}
        shareAction={saveSharing}
      />

      <div className="container mx-auto px-4 py-8">

        <RegistryTabs
          totalItems={totalItems}
          purchaseCount={purchases.length}
          suggestionCount={pendingSuggestions.length}
          perksCount={readyPerkCount(perkRows)}
          itemsContent={
            <>
              <ListItemsToolbar
                heading="Items"
                actions={[
                  ...(copy.checklistAvailable
                    ? [
                        {
                          id: "checklist",
                          label: "Checklist",
                          icon: ListChecks,
                          href: `/demo/dashboard/registry/${registry.id}/checklist`,
                          button: (
                            <Button variant="outline" asChild>
                              <Link href={`/demo/dashboard/registry/${registry.id}/checklist`}>
                                <span className="inline-flex items-center gap-1.5">
                                  <ProgressCircle
                                    value={
                                      checklistProgress.total > 0
                                        ? (checklistProgress.matched / checklistProgress.total) * 100
                                        : 0
                                    }
                                    size={20}
                                    strokeWidth={2}
                                  />
                                  Checklist
                                </span>
                              </Link>
                            </Button>
                          ),
                        },
                      ]
                    : []),
                  { id: "categories", label: "Categories", icon: FolderOpen, onAction: () => setCategoriesOpen(true) },
                ]}
                fund={{ registryId: registry.id, action: fundActions.add }}
                addItem={<DemoAddItemDialog categories={categories} onAdd={handleAddItem} />}
              />
              <DemoCategoryManager
                categories={categories}
                onAdd={handleAddCategory}
                onRename={handleRenameCategory}
                onDelete={handleDeleteCategory}
                open={categoriesOpen}
                onOpenChange={setCategoriesOpen}
              />

              {plainLinkGroups.length > 0 && (
                <div className="mb-6">
                  <PlainLinksNotice
                    registryId={registry.id}
                    groups={plainLinkGroups}
                    hideAction={async () => undefined}
                  />
                </div>
              )}

              <div className="flex gap-8 items-start">
                {navItems.length >= 1 && <CategoryNav categories={navItems} />}
                <div className="flex-1 min-w-0 space-y-8">
                  {funds.length > 0 && (
                    <div id="gift-funds" className="scroll-mt-20">
                      <h3 className="font-display text-lg font-semibold mb-3 flex items-center gap-2">
                        Gift Funds
                        <Badge variant="secondary">{funds.length}</Badge>
                      </h3>
                      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                        {funds.map((fund) => (
                          <CashFundCard
                            key={fund.id}
                            fund={fund}
                            registryId={registry.id}
                            purchases={activePurchasesByFund(fund.id)}
                            updateAction={fundActions.update}
                            deleteAction={fundActions.remove}
                          />
                        ))}
                      </div>
                    </div>
                  )}

                  {categories.map((category) => {
                    const categoryItems = itemsByCategory.get(category.id) || [];
                    if (categoryItems.length === 0) return null;

                    return (
                      <div key={category.id} id={getCategorySectionId(category.id)} className="scroll-mt-20">
                        <h3 className="font-display text-lg font-semibold mb-3 flex items-center gap-2">
                          {category.name}
                          <Badge variant="secondary">{categoryItems.length}</Badge>
                        </h3>
                        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                          {categoryItems.map((item) => itemCard(item, category.name))}
                        </div>
                      </div>
                    );
                  })}

                  {uncategorized.length > 0 && (
                    <div id={getCategorySectionId(null)} className="scroll-mt-20">
                      <h3 className="font-display text-lg font-semibold mb-3">Other</h3>
                      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">{uncategorized.map((item) => itemCard(item))}</div>
                    </div>
                  )}
                </div>
              </div>

              {editingItem && (
                <DemoEditItemDialog
                  // Another item starts over with its own link and photo.
                  key={editingItem.id}
                  item={editingItem}
                  categories={categories}
                  registryId={registry.id}
                  linkedRegistries={registry.registry_type === "baby" ? linkedRegistries : undefined}
                  storesWithRegistryLinks={storesWithRegistryLinks(items.map((i) => i.external_url))}
                  open={!!editingItem}
                  onOpenChange={(open) => {
                    if (!open) setEditingItem(null);
                  }}
                  onSave={handleUpdateItem}
                  onDelete={handleDeleteItem}
                />
              )}
            </>
          }
          purchasesContent={
            <DemoGiftActivity purchases={purchases} items={items} />
          }
          suggestionsContent={
            <SuggestionInbox suggestions={suggestions} registryId={registry.id} handlers={suggestionHandlers} />
          }
          perksContent={
            perkRows.length > 0 ? (
              <StorePerksCard
                registryId={registry.id}
                rows={perkRows}
                emails={parseStorePerksState(registry.settings).emails}
                hasDueDate={!!registry.event_date}
                basePath="/demo"
                saveAction={async () => undefined}
              />
            ) : undefined
          }
        />
      </div>

      <ScrollToTop />
    </DemoOwnerShell>
  );
}
