import { categoryIconIds, labelIconIds, tintIds } from "./visuals";

describe("visuals", () => {
  it("offers 30 category icons and 18 tints", () => {
    expect(categoryIconIds).toHaveLength(30);
    expect(tintIds).toHaveLength(18);
  });

  it.each([
    ["category icons", categoryIconIds],
    ["label icons", labelIconIds],
    ["tints", tintIds],
  ])("has no duplicate %s", (_name, ids) => {
    expect(new Set(ids).size).toBe(ids.length);
  });
});
