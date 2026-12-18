import type { Context } from "hono";
import type { AppContext } from "../context";
import { appVersion } from "../lib/version";

export function getHealth(ctx: AppContext) {
  return (c: Context) => {
    let database: "ok" | "error" = "ok";
    try {
      ctx.db.$client.query("SELECT 1").get();
    } catch {
      database = "error";
    }
    return c.json({ status: database === "ok" ? "ok" : "error", version: appVersion, database }, database === "ok" ? 200 : 503);
  };
}
