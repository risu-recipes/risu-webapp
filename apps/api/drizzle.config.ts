import { defineConfig } from "drizzle-kit";

// Only used to generate migrations (`pnpm db:generate`); the app applies them at startup
export default defineConfig({
  schema: "./src/db/schema",
  out: "./drizzle",
  dialect: "sqlite",
});
