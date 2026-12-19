import { describe, expect, it } from "vitest";
import { connectPath, connectRequestIdOf } from "./connect";

describe("connect paths", () => {
  it("builds the consent page of a request", () => {
    expect(connectPath("a b")).toBe("/connect?request=a%20b");
  });

  it("finds the request in a return address to the consent page only", () => {
    expect(connectRequestIdOf(connectPath("req1"))).toBe("req1");
    expect(connectRequestIdOf("/connect/error?request=req1")).toBeNull();
    expect(connectRequestIdOf("/settings")).toBeNull();
    expect(connectRequestIdOf(undefined)).toBeNull();
  });
});
