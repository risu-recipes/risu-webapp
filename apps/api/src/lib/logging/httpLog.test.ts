import { describe, expect, it } from "bun:test";
import { paramsOf } from "./httpLog";

describe("paramsOf", () => {
  it("reads the parameters of a route pattern from a path", () => {
    expect(paramsOf("/api/v1/admin/users/:id/ban", "/api/v1/admin/users/u1/ban")).toEqual({ id: "u1" });
    expect(paramsOf("/api/v1/admin/backups/:name", "/api/v1/admin/backups/backup-1.db")).toEqual({ name: "backup-1.db" });
    expect(paramsOf("/api/v1/admin/settings", "/api/v1/admin/settings")).toEqual({});
  });

  it("decodes values and keeps a value it cannot decode", () => {
    expect(paramsOf("/x/:id", "/x/a%20b")).toEqual({ id: "a b" });
    expect(paramsOf("/x/:id", "/x/%E0%A4%A")).toEqual({ id: "%E0%A4%A" });
  });

  it("drops the pattern of a parameter with a regular expression", () => {
    expect(paramsOf("/x/:id{[0-9]+}", "/x/42")).toEqual({ id: "42" });
  });
});
