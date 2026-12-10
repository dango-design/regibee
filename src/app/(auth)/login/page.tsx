import { Suspense } from "react";
import { getSignInProviders } from "@/lib/sign-in-providers-server";
import { LoginForm } from "./login-form";

export default async function LoginPage() {
  const providers = await getSignInProviders();
  return (
    <Suspense>
      <LoginForm providers={providers} />
    </Suspense>
  );
}
