import type { AppContext } from "../context";
import { Hono } from "hono";
import { createOpenApi } from "../controllers/openapiController";

export function openApiRoutes(ctx: AppContext) {
  const { spec, docs } = createOpenApi(ctx);
  return new Hono().get("/api/v1/openapi.json", spec).get("/api/docs", docs);
}
