"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cx } from "@/lib/utils/cx";

// An empty page for the preview. The doctype matters: without one the browser
// lays it out in its old quirks mode.
const EMPTY_PAGE = "<!doctype html><html><head></head><body></body></html>";

/** Keeps the preview's <head> and theme the same as this page's. Returns how to stop. */
function copyPageStyles(from: Document, to: Document): () => void {
  const copies = new Map<Node, HTMLElement>();
  const copyAttributes = () => {
    for (const [source, target] of [
      [from.documentElement, to.documentElement],
      [from.body, to.body],
    ]) {
      target.className = source.className;
      // The fonts are variables on <html> (src/app/layout.tsx).
      if (source === from.documentElement) target.style.cssText = source.style.cssText;
    }
    // A dialog stops the page under it from scrolling. The preview scrolls on its own.
    to.documentElement.style.overflow = "";
    to.documentElement.style.paddingRight = "";
    to.documentElement.lang = from.documentElement.lang;
  };
  const copyStyles = () => {
    const sources = new Set<Node>(from.head.querySelectorAll('style, link[rel="stylesheet"]'));
    for (const [source, copy] of copies) {
      if (sources.has(source)) continue;
      copy.remove();
      copies.delete(source);
    }
    for (const source of sources) {
      const copy = copies.get(source);
      if (!copy) {
        const next = source.cloneNode(true) as HTMLElement;
        copies.set(source, next);
        to.head.appendChild(next);
      } else if (copy.textContent !== source.textContent) {
        copy.textContent = source.textContent;
      }
    }
  };
  copyAttributes();
  copyStyles();
  const head = new MutationObserver(copyStyles);
  head.observe(from.head, { childList: true, subtree: true, characterData: true });
  const theme = new MutationObserver(copyAttributes);
  theme.observe(from.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => {
    head.disconnect();
    theme.disconnect();
  };
}

/**
 * Draws its children in a window of their own, `width` pixels wide, shrunk to
 * fit the space there is. Tailwind's breakpoints and the parts of a page that
 * stay put follow that window, not the browser's, so a computer's layout shows
 * right on a phone and the other way round. It scrolls by itself. Nothing in
 * it can be clicked, and Tab skips it.
 */
export function PreviewWindow({
  width,
  title,
  className,
  children,
}: {
  width: number;
  /** The frame's name for screen readers. */
  title: string;
  /** Give it a height. */
  className?: string;
  children: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const [page, setPage] = useState<Document | null>(null);

  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const observer = new ResizeObserver(() => {
      // Hidden, as in a tab that isn't open, it has no size: keep the last one.
      if (element.clientWidth > 0) setSize({ width: element.clientWidth, height: element.clientHeight });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // On a page drawn by the server, the frame can load before React is there to
  // hear it. Only the frame's own page has a doctype, not the blank one before it.
  useEffect(() => {
    const loaded = frame.current?.contentDocument;
    if (loaded?.doctype && loaded.readyState === "complete") setPage(loaded);
  }, []);

  useEffect(() => (page ? copyPageStyles(document, page) : undefined), [page]);

  const scale = size ? Math.min(1, size.width / width) : 1;
  return (
    <div ref={box} className={cx("relative overflow-hidden", className)}>
      <iframe
        ref={frame}
        title={title}
        srcDoc={EMPTY_PAGE}
        onLoad={() => setPage(frame.current?.contentDocument ?? null)}
        tabIndex={-1}
        className="absolute top-0 left-0 origin-top-left border-0 bg-primary"
        style={{ width, height: size ? size.height / scale : "100%", transform: `scale(${scale})` }}
      />
      {page && createPortal(<div inert>{children}</div>, page.body)}
    </div>
  );
}
