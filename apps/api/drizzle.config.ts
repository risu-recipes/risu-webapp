import { defineConfig } from "drizzle-kit";

// Only for `pnpm db:generate`; the app applies migrations at startup
export default defineConfig({
  schema: "./src/db/schema",
  out: "./drizzle",
  dialect: "sqlite",
});
