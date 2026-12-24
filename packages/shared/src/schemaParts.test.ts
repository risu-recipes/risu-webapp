import { describe, expect, it } from "vitest";
import { z } from "zod";
import { atLeastOneField, pageFields } from "./schemaParts";

describe("schema parts", () => {
  it("page a list: the first page of the usual size, within the limit", () => {
    const query = z.object(pageFields({ size: 25, max: 100 }));
    expect(query.parse({})).toEqual({ page: 1, pageSize: 25 });
    expect(query.parse({ page: "3", pageSize: "100" })).toEqual({ page: 3, pageSize: 100 });
    expect(query.safeParse({ pageSize: "101" }).success).toBe(false);
    expect(query.safeParse({ page: "0" }).success).toBe(false);
  });

  it("want something to change in a patch", () => {
    const patch = z.strictObject({ name: z.string() }).partial().refine(...atLeastOneField);
    expect(patch.safeParse({ name: "a" }).success).toBe(true);
    expect(patch.safeParse({}).success).toBe(false);
  });
});
