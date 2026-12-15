"use client"

import {
  CircleCheckIcon,
  InfoIcon,
  Loader2Icon,
  OctagonXIcon,
  TriangleAlertIcon,
} from "lucide-react"
import { useTheme } from "next-themes"
import { Toaster as Sonner, type ToasterProps } from "sonner"

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = "system" } = useTheme()

  return (
    <Sonner
      theme={theme as ToasterProps["theme"]}
      className="toaster group"
      icons={{
        success: <CircleCheckIcon className="size-4" />,
        info: <InfoIcon className="size-4" />,
        warning: <TriangleAlertIcon className="size-4" />,
        error: <OctagonXIcon className="size-4" />,
        loading: <Loader2Icon className="size-4 animate-spin" />,
      }}
      style={
        {
          // Colors from src/styles/theme.css, which follow dark mode. A name that
          // isn't there leaves a toast see-through.
          "--normal-bg": "var(--color-bg-primary_alt)",
          "--normal-text": "var(--color-text-primary)",
          "--normal-border": "var(--color-border-secondary)",
          "--border-radius": "var(--radius)",
        } as React.CSSProperties
      }
      // sonner picks this color from the device's setting, which the site's own
      // Light and Dark choice can differ from.
      toastOptions={{ classNames: { description: "!text-secondary" } }}
      {...props}
    />
  )
}

export { Toaster }
