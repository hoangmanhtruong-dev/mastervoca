import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: ["**/*.cjs"],
    rules: {
      "@typescript-eslint/no-require-imports": "off",
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Thư viện Python của công cụ TTS và thư mục build, không phải mã của app
    "tools/tts/**",
    "tools/exam-check/.venv/**",
    "tools/exam-check/.cache/**",
    "src-tauri/target/**",
    "dist-msix/**",
    ".agy-runs/**",
  ]),
]);

export default eslintConfig;
