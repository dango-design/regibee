"use client";

import { useContext, useState } from "react";
import type { PopoverProps } from "react-aria-components";
import { OverlayTriggerStateContext, Popover as AriaPopover } from "react-aria-components";

/**
 * React Aria's popover, for any popover that fades out as it closes. Use this
 * instead of theirs.
 *
 * Theirs stays on the page while it fades out. Opened again before it's gone,
 * the same one comes back, and it moves the keyboard into itself only when it's
 * first added. So the menu was open, everything behind it was shut off, and
 * Escape and the arrow keys did nothing. This one starts over with a new
 * popover when that happens. It's still so in react-aria-components 1.23.
 */
export function Popover(props: PopoverProps) {
    const trigger = useContext(OverlayTriggerStateContext);
    const isOpen = props.isOpen ?? trigger?.isOpen ?? false;
    // The popover on the page: null once it has finished fading out.
    const [element, setElement] = useState<HTMLElement | null>(null);
    const [last, setLast] = useState({ isOpen, key: 0 });
    if (isOpen !== last.isOpen) {
        setLast({ isOpen, key: isOpen && element ? last.key + 1 : last.key });
    }
    return <AriaPopover key={last.key} {...props} ref={setElement} />;
}
