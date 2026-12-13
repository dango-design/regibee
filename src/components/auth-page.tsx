import Link from "next/link";
import type { ReactNode } from "react";
import { HeadlineStickers, LandingMotion, TINT_SHADING } from "@/components/landing-decor";
import { Logo } from "@/components/logo";
import { cx } from "@/lib/utils/cx";

/**
 * The sign-in and sign-up pages, and the others an account's emails lead to:
 * a headline on the home page's shading, with its hearts and stars, and the
 * form in a card under it. Mark a word or two of the title with MarkedWords.
 */
export function AuthPage({ title, intro, children }: { title: ReactNode; intro?: ReactNode; children: ReactNode }) {
  return (
    <main className={cx("relative isolate flex min-h-screen flex-col items-center overflow-hidden bg-linear-to-b from-70% to-transparent px-4 pt-8 pb-12 sm:pt-12", TINT_SHADING.blush)}>
      <LandingMotion />
      <HeadlineStickers longHeadline />

      <div className="relative my-auto flex w-full max-w-md flex-col items-center">
        <Link href="/" className="rounded-md font-semibold outline-focus-ring focus-visible:outline-2 focus-visible:outline-offset-4">
          <Logo size="lg" />
        </Link>
        {/* On a phone, narrow enough to stay clear of the hearts and stars beside it. */}
        <h1 className="mt-7 max-w-72 text-center text-4xl font-bold tracking-tight text-balance sm:max-w-full sm:text-5xl">{title}</h1>
        {intro && <p className="mt-4 max-w-full text-center text-balance break-words text-tertiary">{intro}</p>}
        <div className="mt-8 w-full rounded-[1.75rem] border border-secondary bg-primary p-6 shadow-[0_16px_40px_rgba(35,27,24,0.12)] sm:p-8">{children}</div>
      </div>
    </main>
  );
}
