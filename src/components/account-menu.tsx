"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Camera, ChevronDown, LifeBuoy, LogOut, Moon, MonitorSmartphone, Settings, Sun, SunMoon, UserPlus, UserRound } from "lucide-react";
import { Button as AriaButton, RouterProvider, SubmenuTrigger } from "react-aria-components";
import { Dropdown } from "@/components/base/dropdown/dropdown";
import { ProfileAvatar } from "@/components/profile-avatar";
import { cx } from "@/lib/utils/cx";
import { hidePhotoAsk } from "@/lib/photo-ask";
import { parseThemeChoice, readThemeChoice, saveThemeChoice } from "@/lib/theme-choice";
import type { NavAccount } from "@/components/nav-bar";

// The account menu in the top bar. nav-bar.tsx loads it on its own, so
// signed-out visitors don't download the menu code.
export function AccountMenu({ account, basePath, demo }: { account: NavAccount; basePath: string; demo: boolean }) {
  const router = useRouter();
  const count = account.followRequestCount;
  const requestLabel = count === 1 ? "1 follow request" : `${count} follow requests`;

  const photoInput = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const publicId = account.publicId;
  const canAddPhoto = Boolean(publicId) && !account.photoUrl && !demo;

  // The upload code loads on the pick, like the Supabase client below.
  const addPhoto = async (file: File) => {
    if (!publicId) return;
    setUploading(true);
    try {
      const [{ uploadProfilePhoto }, { setProfilePhoto }] = await Promise.all([
        import("@/lib/upload-profile-photo"),
        import("@/lib/actions/profile"),
      ]);
      const uploaded = await uploadProfilePhoto(publicId, file);
      const error = "error" in uploaded ? uploaded.error : (await setProfilePhoto(uploaded.url)).error;
      if (error) {
        toast.error(error);
        return;
      }
      toast.success("Photo added");
      hidePhotoAsk();
      router.refresh();
    } catch {
      toast.error("The photo didn't upload. Try again.");
    } finally {
      setUploading(false);
    }
  };

  const signOut = async () => {
    // The demo has no session to end. Leaving it goes back to the home page.
    if (!demo) {
      // The Supabase client is a big download, and signing out is the only
      // thing on most pages that needs it in the browser, so it loads on the
      // click.
      const { createClient } = await import("@/utils/supabase/client");
      // "local" ends only this browser's session. Without it, Supabase ends the
      // account's sessions everywhere, and the phone app's requests then fail
      // with "Sign in first." The app signs out the same way.
      await createClient().auth.signOut({ scope: "local" });
    }
    router.push("/");
    router.refresh();
  };

  return (
    <RouterProvider navigate={router.push}>
      {/* Outside the menu, which closes as soon as "Add a photo" is picked. */}
      {canAddPhoto && (
        <input
          ref={photoInput}
          type="file"
          accept="image/*"
          className="hidden"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void addPhoto(file);
          }}
        />
      )}
      <Dropdown.Root>
        <AriaButton
          aria-label={count > 0 ? `Account menu, ${requestLabel}` : "Account menu"}
          className={({ isFocusVisible, isHovered, isPressed }) =>
            cx(
              "relative flex cursor-pointer items-center gap-1 rounded-full p-1 outline-focus-ring transition-colors",
              (isHovered || isPressed) && "bg-secondary",
              isFocusVisible && "outline-2 outline-offset-2",
            )
          }
        >
          <ProfileAvatar size="lg" name={account.name} photoUrl={account.photoUrl} fallbackClassName="text-secondary" />
          <ChevronDown aria-hidden="true" className="hidden h-4 w-4 text-tertiary md:block" />
          {count > 0 && (
            <span
              aria-hidden="true"
              className="absolute top-1 left-8 h-2.5 w-2.5 rounded-full bg-error-solid ring-2 ring-bg-primary"
            />
          )}
        </AriaButton>
        <Dropdown.Popover placement="bottom end" className="w-64">
          <div className="border-b border-secondary px-4 py-3">
            <p className="truncate text-sm font-semibold text-primary">{account.name}</p>
            {account.email && <p className="truncate text-sm text-tertiary">{account.email}</p>}
          </div>
          <Dropdown.Menu
            aria-label="Account"
            selectionMode="none"
            onAction={(key) => {
              if (key === "sign-out") signOut();
              if (key === "add-photo") photoInput.current?.click();
            }}
          >
            <Dropdown.Item id="profile" href={account.profilePath} icon={UserRound} label="Your profile" />
            {canAddPhoto && (
              <Dropdown.Item id="add-photo" icon={Camera} label={uploading ? "Uploading…" : "Add a photo"} isDisabled={uploading} />
            )}
            <Dropdown.Item
              id="requests"
              href={`${basePath}/dashboard/account#follow-requests`}
              icon={UserPlus}
              label="Follow requests"
              addon={count > 0 ? String(count) : undefined}
            />
            <Dropdown.Item id="account" href={`${basePath}/dashboard/account`} icon={Settings} label="Account settings" />
            {account.support && !demo && <Dropdown.Item id="support" href="/support" icon={LifeBuoy} label="Support" />}
            <SubmenuTrigger>
              <Dropdown.Item id="appearance" icon={SunMoon} label="Appearance" />
              <Dropdown.Popover placement="end top" className="w-48">
                <AppearanceMenu />
              </Dropdown.Popover>
            </SubmenuTrigger>
            <Dropdown.Separator />
            <Dropdown.Item id="sign-out" icon={LogOut} label={demo ? "Leave the demo" : "Sign out"} />
          </Dropdown.Menu>
        </Dropdown.Popover>
      </Dropdown.Root>
    </RouterProvider>
  );
}

// Light, dark, or whatever the device is set to. It's saved in this browser
// only (src/lib/theme-choice.ts). The menu mounts each time it opens, so it
// reads the saved choice then.
function AppearanceMenu() {
  const [choice, setChoice] = useState(readThemeChoice);
  return (
    <Dropdown.Menu
      aria-label="Appearance"
      selectionMode="single"
      disallowEmptySelection
      selectedKeys={[choice]}
      onSelectionChange={(keys) => {
        if (keys === "all") return;
        const next = parseThemeChoice(String([...keys][0]));
        setChoice(next);
        saveThemeChoice(next);
      }}
    >
      <Dropdown.Item id="device" icon={MonitorSmartphone} label="Match device" />
      <Dropdown.Item id="light" icon={Sun} label="Light" />
      <Dropdown.Item id="dark" icon={Moon} label="Dark" />
    </Dropdown.Menu>
  );
}
