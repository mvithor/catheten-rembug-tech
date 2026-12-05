import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Struktur AGENTS.md: kode klien tidak mengimpor modul server.
  {
    files: ["components/**/*.{ts,tsx}", "hooks/**/*.{ts,tsx}", "lib/ui/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex: "^(@/|(\\.\\./)+)((lib/)?(db|ai|wa|proses|layanan))(/|$)",
              message: "Modul server (db, ai, wa, proses, layanan) tidak boleh diimpor kode klien.",
            },
          ],
        },
      ],
    },
  },
  // Struktur AGENTS.md: format tanggal, jam, dan uang hanya di lib/format.ts.
  {
    files: ["**/*.{js,jsx,mjs,ts,tsx,mts}"],
    // lib/ui/format.ts dikecualikan sampai menjadi re-ekspor lib/format.ts.
    ignores: ["lib/format.ts", "lib/ui/format.ts", "lib/periksa/tanggal.ts", "components/ui/**"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "MemberExpression[object.name='Intl'][property.name=/^(NumberFormat|DateTimeFormat)$/]",
          message: "Pakai formatter dari lib/format.ts.",
        },
        {
          selector: "MemberExpression[property.name=/^toLocale(String|DateString|TimeString)$/]",
          message: "Pakai formatter dari lib/format.ts.",
        },
      ],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    ".agents/**",
    ".claude/**",
  ]),
]);

export default eslintConfig;
