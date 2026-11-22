//  @ts-check

import convexPlugin from "@convex-dev/eslint-plugin";
import stylistic from "@stylistic/eslint-plugin";
import { tanstackConfig } from "@tanstack/eslint-config";

export default [
  ...tanstackConfig.map((config) =>
    config.plugins?.["@stylistic"]
      ? {
          ...config,
          plugins: { ...config.plugins, "@stylistic": stylistic },
        }
      : config,
  ),
  ...convexPlugin.configs.recommended,
  {
    plugins: {
      "@stylistic": stylistic,
    },
    rules: {
      "import/no-cycle": "off",
      "import/order": "off",
      "sort-imports": "off",
      "@typescript-eslint/array-type": "off",
      "@typescript-eslint/require-await": "off",
      "pnpm/json-enforce-catalog": "off",
      "linebreak-style": ["error", "unix"],
      "@stylistic/quotes": ["error", "double", { avoidEscape: true }],
      "@stylistic/semi": ["error", "always"],
      "@stylistic/jsx-quotes": ["error", "prefer-double"],
    },
  },
  {
    ignores: [
      "eslint.config.js",
      "prettier.config.js",
      ".output/**",
      ".vercel/**",
      // Vendored agent skills (.claude/skills symlinks to .agents/skills).
      ".agents/**",
      ".claude/**",
      "src/routeTree.gen.ts",
      "convex/_generated/**",
      "convex/**/_generated/**",
      "convex/betterAuth/schema.ts",
    ],
  },
];
