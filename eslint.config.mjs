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
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Демо кейсов — сгенерированные статические копии, руками не правим (см. CLAUDE.md).
    "public/cases/**",
    // Сборщики демо: скрипты, которые попадают в копии как есть.
    "tools/cases/**",
  ]),
]);

export default eslintConfig;
