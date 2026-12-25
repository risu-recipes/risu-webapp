import { renderHook } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { useVisibilityHint } from "./useVisibilityHint";

const mocks = vi.hoisted(() => ({ communities: [] as object[] }));

vi.mock("./useCommunities", () => ({ useCommunities: (isNeeded: boolean) => (isNeeded ? mocks.communities : []) }));

const hintFor = (isShown?: boolean) => renderHook(() => useVisibilityHint(isShown)).result.current;

it("says that public reaches the other servers once this one is in a community", () => {
  mocks.communities = [];
  expect(hintFor()("public")).toBe("Everyone on this server can see it.");
  mocks.communities = [{ id: "c1" }];
  expect(hintFor()("public")).toBe("Everyone on this server and on the servers in its communities can see it.");
  expect(hintFor()("private")).toBe("Only you can see it.");
  expect(hintFor(false)("public")).toBe("Everyone on this server can see it.");
});
