"use client";

import { useState } from "react";
import { Check, Copy, ExternalLink } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import type { PaymentMethods } from "@/lib/types";
import { paypalPayUrl, venmoPayUrl } from "@/lib/payment-links";
import { paymentMarkUri, type PaymentService } from "@/lib/payment-marks";
import { midSentence } from "@/lib/registry-copy";

function hasPaymentMethod(paymentMethods?: PaymentMethods): paymentMethods is PaymentMethods {
  return !!paymentMethods && !!(paymentMethods.venmo || paymentMethods.paypal || paymentMethods.zelle);
}

/** The payment service's logo tile. The name is always beside it, so it has no alt text. */
function PaymentMark({ service, className }: { service: PaymentService; className: string }) {
  // eslint-disable-next-line @next/next/no-img-element -- a drawing in the page itself, with nothing to optimize
  return <img src={paymentMarkUri(service)} alt="" className={`shrink-0 ${className}`} />;
}

function PayLink({ href, service, demo, onUse }: { href: string; service: string; demo?: boolean; onUse?: () => void }) {
  const label = (
    <span className="inline-flex items-center gap-1.5">
      Pay with {service}
      <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
    </span>
  );
  // The demo's handles may belong to real people, so its buttons go nowhere.
  if (demo) {
    return (
      <button type="button" onClick={onUse} className={buttonVariants({ variant: "outline", className: "w-full" })}>
        {label}
      </button>
    );
  }
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={onUse}
      className={buttonVariants({ variant: "outline", className: "w-full" })}
    >
      {label}
    </a>
  );
}

/**
 * One payment method: its logo and name, the handle with a Copy button, and a Pay
 * button when we can build a link. The handle is always there to copy, in
 * case the link doesn't open the app on the guest's phone.
 */
function PaymentMethodCard({
  service,
  handle,
  href,
  hint,
  demo,
  onUse,
}: {
  service: PaymentService;
  handle: string;
  href: string | null;
  /** Shown only when there's no Pay button. */
  hint: string;
  demo?: boolean;
  onUse?: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    // Even if the browser refuses the copy, the guest is on their way to pay.
    onUse?.();
    navigator.clipboard
      ?.writeText(handle)
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      })
      .catch(() => {});
  };
  return (
    <div className="space-y-2 rounded-lg border border-primary px-3 py-2">
      <div className="flex items-center gap-3">
        <PaymentMark service={service} className="h-6 w-9" />
        <div className="min-w-0 flex-1 text-sm">
          <p className="font-medium text-primary">{service}</p>
          <p className="break-all text-secondary">{handle}</p>
          {!href && <p className="text-xs text-tertiary">{hint}</p>}
        </div>
        <button
          type="button"
          onClick={copy}
          aria-label={copied ? `Copied ${service} handle` : `Copy ${service} handle`}
          className={buttonVariants({ variant: "outline", size: "sm", className: "shrink-0" })}
        >
          <span className="inline-flex items-center gap-1.5">
            {copied ? <Check className="h-4 w-4 shrink-0" /> : <Copy className="h-4 w-4 shrink-0" />}
            {copied ? "Copied" : "Copy"}
          </span>
        </button>
      </div>
      {href && <PayLink href={href} service={service} demo={demo} onUse={onUse} />}
    </div>
  );
}

interface PaymentOptionsProps {
  paymentMethods?: PaymentMethods;
  /** Filled in where the service takes an amount. Leave out when it's unknown. */
  amount?: number | null;
  /** Filled in where the service takes a note (Venmo only). */
  note?: string;
  parentName: string;
  /** The demo registry: pay buttons don't open anything. */
  demo?: boolean;
  /** Runs when the guest copies a handle or opens a payment app. */
  onUse?: () => void;
}

/**
 * A card per payment method with a Copy button for the handle. Venmo, and
 * PayPal with a PayPal.Me name, also get a button that opens the app with the
 * amount filled in. A PayPal email or a Zelle handle can only be copied.
 */
export function PaymentOptions({ paymentMethods, amount, note, parentName, demo, onUse }: PaymentOptionsProps) {
  if (!hasPaymentMethod(paymentMethods)) {
    return (
      <p className="text-sm text-secondary">
        No Venmo, PayPal or Zelle yet. Ask {midSentence(parentName)} how to send it.
      </p>
    );
  }

  const venmoUrl = venmoPayUrl({ handle: paymentMethods.venmo, amount, note });
  const paypalUrl = paypalPayUrl({ handle: paymentMethods.paypal, amount });

  return (
    <div className="grid gap-2">
      {paymentMethods.venmo && (
        <PaymentMethodCard
          service="Venmo"
          handle={paymentMethods.venmo}
          href={venmoUrl}
          hint="Send it in the Venmo app."
          demo={demo}
          onUse={onUse}
        />
      )}
      {paymentMethods.paypal && (
        <PaymentMethodCard
          service="PayPal"
          handle={paymentMethods.paypal}
          href={paypalUrl}
          hint="Send it in PayPal."
          demo={demo}
          onUse={onUse}
        />
      )}
      {paymentMethods.zelle && (
        <PaymentMethodCard
          service="Zelle"
          handle={paymentMethods.zelle}
          href={null}
          hint="Send it from your bank's app."
          onUse={onUse}
        />
      )}
      {demo && (venmoUrl || paypalUrl) && (
        <p className="text-xs text-tertiary">In the demo, these buttons don&apos;t open Venmo or PayPal.</p>
      )}
    </div>
  );
}
