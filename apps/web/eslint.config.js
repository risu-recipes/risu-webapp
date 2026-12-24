import { createConfig } from "@risu/eslint-config";

const farAway = { group: ["../../*"], message: "Use @/ for what is more than one folder up." };
const pages = { group: ["**/pages/**"], message: "Shared code must not reach into a page: move what both need to utils/, hooks/ or components/." };

export default createConfig({ react: true }).append({
  files: ["src/**/*.{ts,tsx}"],
  rules: { "no-restricted-imports": ["error", { patterns: [farAway] }] },
}, {
  files: ["src/{api,components,contexts,hooks,models,utils}/**/*.{ts,tsx}"],
  rules: { "no-restricted-imports": ["error", { patterns: [farAway, pages] }] },
});
