import { defineConfig } from "@playwright/test";
import base from "./playwright.config";
const [site, pushes] = base.webServer as { command: string; env: Record<string, string> }[];
const env = { ...site.env, NEXT_DIST_DIR: ".next-e2e-prod" };
const command = process.env.PROD_BUILD === "1" ? "npx next build && npx next start --port 3100" : "npx next start --port 3100";
export default defineConfig({ ...base, webServer: [{ ...site, command, env, timeout: 600_000 }, pushes] as never });
