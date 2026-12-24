import { beforeEach, describe, expect, it, vi } from "vitest";
import { getCookResults, getCookSuggestions, getStaples, saveStaples } from "./cook";

const mocks = vi.hoisted(() => ({ request: vi.fn() }));

vi.mock("./client", () => ({ request: mocks.request }));

describe("cook api", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.request.mockResolvedValue({});
  });

  it("asks for recipes with the foods as one list, and the category only when one is chosen", async () => {
    await getCookResults(["egg", "spinach"], "mine");
    expect(mocks.request).toHaveBeenLastCalledWith("/cook", { query: { foods: "egg,spinach", scope: "mine" } });
    await getCookResults(["egg"], "everyone", "dinner");
    expect(mocks.request).toHaveBeenLastCalledWith("/cook", { query: { foods: "egg", scope: "everyone", category: "dinner" } });
  });

  it("reads the foods the recipes use most", async () => {
    await getCookSuggestions();
    expect(mocks.request).toHaveBeenCalledWith("/cook/suggestions");
  });

  it("reads and saves the foods always at home", async () => {
    await getStaples();
    expect(mocks.request).toHaveBeenLastCalledWith("/staples");
    await saveStaples(["salt"]);
    expect(mocks.request).toHaveBeenLastCalledWith("/staples", { method: "PUT", body: { foodIds: ["salt"] } });
  });
});
