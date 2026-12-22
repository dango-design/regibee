"use client";

import type { FC, ReactNode, RefAttributes } from "react";
import { Check, ChevronRight, DotsVertical } from "@untitledui/icons";
import type {
    ButtonProps as AriaButtonProps,
    MenuItemProps as AriaMenuItemProps,
    MenuProps as AriaMenuProps,
    PopoverProps as AriaPopoverProps,
    SeparatorProps as AriaSeparatorProps,
} from "react-aria-components";
import {
    Button as AriaButton,
    Header as AriaHeader,
    Menu as AriaMenu,
    MenuItem as AriaMenuItem,
    MenuSection as AriaMenuSection,
    MenuTrigger as AriaMenuTrigger,
    Separator as AriaSeparator,
    Text as AriaText,
} from "react-aria-components";
import { Popover } from "@/components/base/popover";
import { cx } from "@/lib/utils/cx";

interface DropdownItemProps extends AriaMenuItemProps {
    /** The label of the item to be displayed. */
    label?: string;
    /** An addon to be displayed on the right side of the item. */
    addon?: string;
    /** If true, the item will not have any styles. */
    unstyled?: boolean;
    /** An icon to be displayed on the left side of the item. */
    icon?: FC<{ className?: string }>;
    /** Shows the item in red, for an action that deletes something. */
    destructive?: boolean;
    /** Drawn on the left in place of an icon, such as a list's swatch. */
    leading?: ReactNode;
    /** A second line under the label. */
    description?: string;
}

const DropdownItem = ({ label, children, addon, icon: Icon, unstyled, destructive, leading, description, ...props }: DropdownItemProps) => {
    if (unstyled) {
        return <AriaMenuItem id={label} textValue={label} {...props} />;
    }

    return (
        <AriaMenuItem
            {...props}
            className={(state) =>
                cx(
                    "group block cursor-pointer px-1.5 py-px outline-hidden",
                    state.isDisabled && "cursor-not-allowed",
                    typeof props.className === "function" ? props.className(state) : props.className,
                )
            }
        >
            {(state) => {
                const labelClass = cx(
                    "truncate text-sm font-semibold",
                    state.isDisabled ? "text-disabled" : destructive ? "text-error-primary" : "text-secondary",
                    state.isFocused && !destructive && "text-secondary_hover",
                );
                return (
                <div
                    className={cx(
                        "relative flex items-center rounded-md px-2.5 py-2 outline-focus-ring transition duration-100 ease-linear",
                        !state.isDisabled && "group-hover:bg-primary_hover",
                        state.isFocused && "bg-primary_hover",
                        state.isFocusVisible && "outline-2 -outline-offset-2",
                    )}
                >
                    {Icon && (
                        <Icon
                            aria-hidden="true"
                            className={cx(
                                "mr-2 size-4 shrink-0 stroke-[2.25px]",
                                state.isDisabled ? "text-fg-disabled" : destructive ? "text-fg-error-secondary" : "text-fg-quaternary",
                            )}
                        />
                    )}

                    {leading && <span className="mr-2.5 flex shrink-0">{leading}</span>}

                    {description ? (
                        // Label and description slots, so the item's name is its label alone.
                        <span className="flex min-w-0 grow flex-col">
                            <AriaText slot="label" className={labelClass}>
                                {label || (typeof children === "function" ? children(state) : children)}
                            </AriaText>
                            <AriaText slot="description" className={cx("truncate text-xs", state.isDisabled ? "text-disabled" : "text-tertiary")}>
                                {description}
                            </AriaText>
                        </span>
                    ) : (
                        <span className={cx("grow", labelClass)}>{label || (typeof children === "function" ? children(state) : children)}</span>
                    )}

                    {/* The chosen item in a menu with selectionMode "single". */}
                    {state.isSelected && <Check aria-hidden="true" className="ml-2 size-4 shrink-0 text-fg-brand-primary" />}

                    {/* An item that opens another menu, such as a list to pick from. */}
                    {state.hasSubmenu && <ChevronRight aria-hidden="true" className="ml-2 size-4 shrink-0 text-fg-quaternary" />}

                    {addon && (
                        <span
                            className={cx(
                                "ml-3 shrink-0 rounded px-1 py-px text-xs font-medium ring-1 ring-secondary ring-inset",
                                state.isDisabled ? "text-disabled" : "text-quaternary",
                            )}
                        >
                            {addon}
                        </span>
                    )}
                </div>
                );
            }}
        </AriaMenuItem>
    );
};

interface DropdownMenuProps<T extends object> extends AriaMenuProps<T> {}

const DropdownMenu = <T extends object>(props: DropdownMenuProps<T>) => {
    return (
        <AriaMenu
            disallowEmptySelection
            selectionMode="single"
            {...props}
            className={(state) =>
                cx("h-min overflow-y-auto py-1 outline-hidden select-none", typeof props.className === "function" ? props.className(state) : props.className)
            }
        />
    );
};

interface DropdownPopoverProps extends AriaPopoverProps {}

const DropdownPopover = (props: DropdownPopoverProps) => {
    return (
        <Popover
            placement="bottom right"
            {...props}
            className={(state) =>
                cx(
                    // transition-none: duration-150 below is for the animation, but it would also make the
                    // popover's height limit change slowly. React Aria measures the menu right after
                    // lifting that limit, so it would think a squeezed menu fits and never open it upward.
                    "w-62 origin-(--trigger-anchor-point) overflow-auto rounded-lg bg-primary shadow-lg ring-1 ring-secondary_alt transition-none will-change-transform",
                    state.isEntering &&
                        "duration-150 ease-out animate-in fade-in placement-right:slide-in-from-left-0.5 placement-top:slide-in-from-bottom-0.5 placement-bottom:slide-in-from-top-0.5",
                    state.isExiting &&
                        "duration-100 ease-in animate-out fade-out placement-right:slide-out-to-left-0.5 placement-top:slide-out-to-bottom-0.5 placement-bottom:slide-out-to-top-0.5",
                    typeof props.className === "function" ? props.className(state) : props.className,
                )
            }
        >
            {props.children}
        </Popover>
    );
};

const DropdownSeparator = (props: AriaSeparatorProps) => {
    return <AriaSeparator {...props} className={cx("my-1 h-px w-full bg-border-secondary", props.className)} />;
};

const DropdownDotsButton = (props: AriaButtonProps & RefAttributes<HTMLButtonElement>) => {
    return (
        <AriaButton
            {...props}
            aria-label="Open menu"
            className={(state) =>
                cx(
                    "cursor-pointer rounded-md text-fg-quaternary outline-focus-ring transition duration-100 ease-linear",
                    (state.isPressed || state.isHovered) && "text-fg-quaternary_hover",
                    (state.isPressed || state.isFocusVisible) && "outline-2 outline-offset-2",
                    typeof props.className === "function" ? props.className(state) : props.className,
                )
            }
        >
            <DotsVertical className="size-5 transition-inherit-all" />
        </AriaButton>
    );
};

export const Dropdown = {
    Root: AriaMenuTrigger,
    Popover: DropdownPopover,
    Menu: DropdownMenu,
    Section: AriaMenuSection,
    SectionHeader: AriaHeader,
    Item: DropdownItem,
    Separator: DropdownSeparator,
    DotsButton: DropdownDotsButton,
};
