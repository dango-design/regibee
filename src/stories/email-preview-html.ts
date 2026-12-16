/**
 * What the "Email preview" iframe shows now. The email changes in place as
 * the host types (src/components/email-frame.tsx), so the iframe's `srcdoc`
 * only has the email it opened with.
 */
export function emailPreviewHtml(preview: HTMLElement): string {
  return (preview as HTMLIFrameElement).contentDocument?.body?.innerHTML ?? "";
}
