import { beforeEach, describe, expect, it, vi } from "vitest";
import { listLibrary } from "./library";

const mocks = vi.hoisted(() => ({ request: vi.fn() }));

vi.mock("./client", () => ({ request: mocks.request }));

describe("listLibrary", () => {
  beforeEach(() => vi.clearAllMocks());

  it("reads the whole library with one request", async () => {
    const library = { recipes: [{ id: "a" }, { id: "b" }], stubs: [{ id: "s1", available: false }] };
    mocks.request.mockResolvedValue(library);
    expect(await listLibrary()).toEqual(library);
    expect(mocks.request).toHaveBeenCalledTimes(1);
    expect(mocks.request).toHaveBeenCalledWith("/library");
  });
});
