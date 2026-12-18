import antfu from "@antfu/eslint-config";

// Shared rules for every package; pass `{ react: true }` for the web app
export function createConfig(options = {}) {
  return antfu({
    stylistic: { indent: 2, quotes: "double", semi: true },
    typescript: true,
    ignores: ["dist", "build", "public", "pnpm-lock.yaml", "**/*.md"],
    rules: {
      "no-console": ["warn", { allow: ["error", "warn"] }],
      "no-alert": "off",
      ...(options.react ? { "react/exhaustive-deps": "error" } : {}),

      // Keep the existing (Prettier-like) code style
      "style/arrow-parens": ["error", "always"],
      "style/brace-style": ["error", "1tbs", { allowSingleLine: true }],
      "style/comma-dangle": ["error", { arrays: "always-multiline", objects: "always-multiline", imports: "always-multiline", exports: "always-multiline", functions: "never" }],
      "style/operator-linebreak": ["error", "after", { overrides: { "?": "before", ":": "before" } }],
      "style/multiline-ternary": "off",
      "style/jsx-one-expression-per-line": "off",
      "antfu/if-newline": "off",
      "antfu/reasonable-newline": "off",
      "antfu/top-level-function": "off",
      "ts/consistent-type-definitions": "off", // interfaces lack the implicit index signature that Record<string, string> needs
      "jsonc/sort-keys": "off",
      "react-refresh/only-export-components": "off", // hooks/constants live next to their component or context by design
      "ts/no-use-before-define": ["error", { functions: false, classes: false, variables: false }], // components are declared below the exported page component
    },
    ...options,
  }, {
    files: ["**/*.test.{ts,tsx}"],
    rules: {
      "prefer-promise-reject-errors": "off", // tests reject with non-Error values on purpose
    },
  });
}
