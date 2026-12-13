import type { Meta, StoryObj } from "@storybook/react";
import ForgotPasswordPage from "@/app/(auth)/forgot-password/page";
import { LoginForm } from "@/app/(auth)/login/login-form";
import { SignupForm } from "@/app/(auth)/signup/signup-form";
import { PHONE_MODES } from "@/stories/viewports";

// The sign-in pages as someone opens them, with both Google and Apple turned on.
const meta: Meta = {
  title: "Pages/Sign in",
  parameters: { layout: "fullscreen", nextjs: { appDirectory: true, navigation: { pathname: "/login" } } },
};
export default meta;
type Story = StoryObj;

export const LogIn: Story = { render: () => <LoginForm providers={["google", "apple"]} /> };

export const LogInDark: Story = { ...LogIn, parameters: { theme: "dark" } };

export const SignUp: Story = { render: () => <SignupForm providers={["google", "apple"]} /> };

export const SignUpOnPhone: Story = {
  ...SignUp,
  parameters: { chromatic: { modes: PHONE_MODES } },
  globals: { viewport: { value: "mobile1" } },
};

export const ForgotPassword: Story = { render: () => <ForgotPasswordPage /> };
