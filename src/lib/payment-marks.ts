// The small logo tiles beside Venmo and PayPal where a guest picks how to pay,
// as SVG text. The website and the phone app both draw them from here.
//
// Both are the companies' own drawings. Don't recolor or redraw them, in dark
// mode either. Their rules, read on 2026-12-15:
// - Venmo: the "acceptance mark" from its integration guidelines, for a list
//   of payment methods, beside the name. The file it offers has an older blue.
//   #008CFF is the blue in those guidelines and at venmo.com/about/brand.
//   https://developer.paypal.com/braintree/files/venmo-merchant-integration-guidelines_011922.pdf
// - PayPal: its symbol, from paypalobjects.com, on a white tile the same shape
//   as Venmo's so its dark blue shows on a dark page.
//
// Keep the logos out of our own Pay buttons, sentences, emails and store
// listings. Venmo's guidelines rule out the first two, and ask for approval
// before its logo is used in marketing.
//
// Zelle is paid from a bank's app, so it gets a plain bank drawing, not a logo.
//
// This file has no imports, so the phone app can share it.

export type PaymentService = "Venmo" | "PayPal" | "Zelle";

/** Every tile is 3 wide by 2 high, like a bank card. */
export const PAYMENT_MARK_RATIO = 3 / 2;

const tile = (content: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 32" fill="none">${content}</svg>`;

const MARKS: Record<PaymentService, string> = {
  Venmo: tile(
    '<rect width="48" height="32" rx="3.2" fill="#008CFF"/>' +
      '<path fill="#fff" d="M33.6 10.24c0 4.783-3.992 10.997-7.232 15.36h-7.4L16 7.447l6.48-.629 1.569 12.917c1.466-2.443 3.275-6.283 3.275-8.9 0-1.434-.24-2.41-.615-3.213L32.61 6.4c.682 1.153.99 2.34.99 3.84z"/>',
  ),
  PayPal: tile(
    '<rect x=".6" y=".6" width="46.8" height="30.8" rx="3.2" fill="#fff" stroke="#EDEDED" stroke-width="1.2"/>' +
      '<g transform="translate(11.13 3.25) scale(.5)">' +
      '<path fill="#002991" d="M38.914 13.35c0 5.574-5.144 12.15-12.927 12.15H18.49l-.368 2.322L16.373 39H7.056l5.605-36h15.095c5.083 0 9.082 2.833 10.555 6.77a9.687 9.687 0 0 1 .603 3.58z"/>' +
      '<path fill="#60CDFF" d="M44.284 23.7A12.894 12.894 0 0 1 31.53 34.5h-5.206L24.157 48H14.89l1.483-9 1.75-11.178.367-2.322h7.497c7.773 0 12.927-6.576 12.927-12.15 3.825 1.974 6.055 5.963 5.37 10.35z"/>' +
      '<path fill="#008CFF" d="M38.914 13.35C37.31 12.511 35.365 12 33.248 12h-12.64L18.49 25.5h7.497c7.773 0 12.927-6.576 12.927-12.15z"/>' +
      "</g>",
  ),
  Zelle: tile(
    '<rect width="48" height="32" rx="3.2" fill="#667085"/>' +
      '<path stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M15.5 24.5h17M18 21v-7M22 21v-7M26 21v-7M30 21v-7M24 7l8 4H16z"/>',
  ),
};

/** The tile as an image address, for an `<img>` or the app's `Image`. */
export function paymentMarkUri(service: PaymentService): string {
  return `data:image/svg+xml;base64,${btoa(MARKS[service])}`;
}
