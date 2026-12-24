import type { Context } from "hono";

/** A parameter of the route's path (`:id`); empty for one the route does not have, which then finds nothing */
export function pathParam(c: Context, name: string): string {
  return c.req.param(name) ?? "";
}
