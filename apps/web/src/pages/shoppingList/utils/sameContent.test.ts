import { describe, expect, it } from "vitest";
import { sameContent } from "./sameContent";

const onToggle = () => {};
const props = { name: "Milk", ids: ["a", "b"], onToggle, note: undefined as string | undefined };

describe("sameContent", () => {
  it("compares the named prop by content", () => {
    expect(sameContent(props, { ...props, ids: ["a", "b"] }, "ids")).toBe(true);
    expect(sameContent(props, { ...props, ids: ["a", "c"] }, "ids")).toBe(false);
  });

  it("compares every other prop by identity", () => {
    expect(sameContent(props, { ...props, name: "Bread" }, "ids")).toBe(false);
    expect(sameContent(props, { ...props, onToggle: () => {} }, "ids")).toBe(false);
  });

  it("notices a prop that was added or left out", () => {
    expect(sameContent(props, { ...props, note: "from Soup" }, "ids")).toBe(false);
    expect(sameContent<Partial<typeof props>>(props, { ids: ["a", "b"], onToggle }, "ids")).toBe(false);
  });
});
