// Changes a page that's already showing into new HTML without loading it
// again, for the email preview (src/components/email-frame.tsx). Only what
// differs is touched, so pictures stay loaded and the page stays scrolled
// where it was.

/** Makes `now` match `next`: its attributes, its text and everything in it. */
export function updateElement(now: Element, next: Element) {
  if (now.isEqualNode(next)) return;
  for (const { name } of [...now.attributes]) if (!next.hasAttribute(name)) now.removeAttribute(name);
  for (const { name, value } of [...next.attributes]) if (now.getAttribute(name) !== value) now.setAttribute(name, value);

  const had = [...now.childNodes];
  const wanted = [...next.childNodes];
  wanted.forEach((node, i) => {
    const old = had[i];
    if (!old) now.append(now.ownerDocument.importNode(node, true));
    else if (old.nodeName !== node.nodeName) old.replaceWith(now.ownerDocument.importNode(node, true));
    else if (old.nodeType === 1) updateElement(old as Element, node as Element);
    else if (old.nodeValue !== node.nodeValue) old.nodeValue = node.nodeValue;
  });
  for (const extra of had.slice(wanted.length)) extra.remove();
}
