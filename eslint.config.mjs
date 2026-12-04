import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    // Generated build, preview, cache and QA-browser artifacts in this workspace.
    ".next*/**",
    ".design-qa/**",
    "out/**",
    "build/**",
    "coverage/**",
    "dist/**",
    "android/app/build/**",
    "android/app/src/main/assets/public/**",
    "android/build/**",
    "android/.gradle/**",
    "*.tsbuildinfo",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
