import { Suspense } from "react";
import { getSignInProviders } from "@/lib/sign-in-providers-server";
import { SignupForm } from "./signup-form";

export default async function SignupPage() {
  const providers = await getSignInProviders();
  return (
    <Suspense>
      <SignupForm providers={providers} />
    </Suspense>
  );
}
