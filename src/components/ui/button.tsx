"use client"

import * as React from "react"
import { mergeProps } from "react-aria"
import {
  Button as UntitledButton,
  type ButtonProps as UntitledButtonProps,
  type Props as UntitledProps,
  styles as untitledStyles,
} from "@/components/base/buttons/button"
import { Tooltip } from "@/components/base/tooltip/tooltip"
import { cn } from "@/lib/utils"
import { cx } from "@/lib/utils/cx"

type ButtonVariant = "default" | "destructive" | "destructive-outline" | "outline" | "secondary" | "ghost" | "link"
type ButtonSize = "default" | "xs" | "sm" | "lg" | "icon" | "icon-xs" | "icon-sm" | "icon-lg"

const variantMap: Record<ButtonVariant, UntitledProps["color"]> = {
  default: "primary",
  destructive: "primary-destructive",
  "destructive-outline": "secondary-destructive",
  outline: "secondary",
  secondary: "secondary",
  ghost: "tertiary",
  link: "link-color",
}

const sizeMap: Record<ButtonSize, UntitledProps["size"]> = {
  default: "sm",
  xs: "sm",
  sm: "sm",
  lg: "md",
  icon: "sm",
  "icon-xs": "sm",
  "icon-sm": "sm",
  "icon-lg": "md",
}

// Extra size overrides not covered by Untitled UI sizes
const sizeOverrides: Partial<Record<ButtonSize, string>> = {
  xs: "!h-6 !gap-1 !rounded-full !px-2 !text-xs !py-0 [&_svg:not([class*='size-'])]:!size-3",
  "icon-xs": "!size-6 !rounded-full !p-0 [&_svg:not([class*='size-'])]:!size-3",
}

/**
 * Generate button class names without rendering (for use with asChild on non-button elements)
 */
function buttonVariants({
  variant = "default",
  size = "default",
  className,
}: { variant?: ButtonVariant; size?: ButtonSize; className?: string } = {}) {
  const utColor = variantMap[variant]
  const utSize = sizeMap[size]
  const isIconSize = size === "icon" || size === "icon-xs" || size === "icon-sm" || size === "icon-lg"
  return cx(
    untitledStyles.common.root,
    untitledStyles.sizes[utSize!].root,
    untitledStyles.colors[utColor!].root,
    isIconSize && "aspect-square p-0 max-sm:min-w-11",
    sizeOverrides[size],
    className,
  )
}

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  disabled,
  loading,
  children,
  ...props
}: React.ComponentProps<"button"> & {
  variant?: ButtonVariant
  size?: ButtonSize
  asChild?: boolean
  /**
   * Shows a spinner beside the words and ignores presses, for the button
   * someone just pressed. Unlike `disabled`, the button keeps keyboard focus:
   * the browser takes focus off a button that becomes disabled. Not used with
   * `asChild`.
   */
  loading?: boolean
}) {
  const utColor = variantMap[variant]
  const utSize = sizeMap[size]
  const isIconSize = size === "icon" || size === "icon-xs" || size === "icon-sm" || size === "icon-lg"

  // asChild with a link: the Untitled UI button gives the styles and React Aria
  // the press states, and the child itself is what's rendered. So a Next Link
  // moves to the next page without loading the whole site again, and a plain
  // <a>, such as a download or a store's page, stays a plain <a>. The child
  // keeps its own props too, such as replace, target or onClick.
  //
  // On the dev server, Next.js 16.3 gives a client component the elements a
  // server component passed it as lazy wrappers while drawing on the server,
  // so isValidElement said no there and the server drew a <button> where the
  // browser drew the link. Children.toArray unwraps them.
  const only = asChild ? React.Children.toArray(children) : []
  const child = only.length === 1 ? only[0] : children
  if (asChild && React.isValidElement(child)) {
    const { children: label, ...linkProps } = child.props as React.ComponentProps<"a">

    if (linkProps.href) {
      return (
        <UntitledButton
          href={linkProps.href}
          // Icon-only links name themselves with aria-label, so keep it.
          aria-label={linkProps["aria-label"] ?? props["aria-label"]}
          color={utColor}
          size={utSize}
          isDisabled={disabled}
          className={cn(
            isIconSize && "aspect-square p-0 max-sm:min-w-11",
            sizeOverrides[size],
            className,
          )}
          render={(domProps) => React.cloneElement(child, mergeProps(domProps, linkProps))}
        >
          {label}
        </UntitledButton>
      )
    }

    // Non-link asChild: clone the child with button styles
    const classes = buttonVariants({ variant, size, className })
    return React.cloneElement(child as React.ReactElement<Record<string, unknown>>, {
      "data-slot": "button",
      className: cn(classes, linkProps.className),
    } as Record<string, unknown>)
  }

  // Regular button rendering via Untitled UI Button.
  // React Aria's Button drops the title attribute, so the browser never shows
  // its tooltip, and an icon-only button named only by title would have no
  // accessible name. So title becomes our own tooltip, shown on hover and on
  // keyboard focus, and an icon-only button's aria-label.
  const { type = "button", onClick, title, ...rest } = props
  const ariaLabel = rest["aria-label"] ?? (isIconSize ? title : undefined)
  const button = (
    <UntitledButton
      color={utColor}
      size={utSize}
      isDisabled={disabled}
      isLoading={loading}
      showTextWhileLoading
      type={type}
      className={cn(
        isIconSize && "aspect-square p-0 max-sm:min-w-11",
        sizeOverrides[size],
        className,
      )}
      onClick={onClick as UntitledButtonProps["onClick"]}
      {...(rest as Omit<UntitledButtonProps, "color" | "size" | "isDisabled" | "type" | "onClick" | "className">)}
      aria-label={ariaLabel}
    >
      {children}
    </UntitledButton>
  )
  return title ? <Tooltip title={title}>{button}</Tooltip> : button
}

export { Button, buttonVariants }
