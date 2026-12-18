import { parseLiveEvent } from "./live";

describe("parseLiveEvent", () => {
  it("parses a known event", () => {
    const event = { id: "1", topic: "public", type: "changed", payload: { resource: "shoppingList" } };
    expect(parseLiveEvent(JSON.stringify(event))).toEqual(event);
  });

  it.each([
    ["not JSON", "{nope"],
    ["not an object", "42"],
    ["null", "null"],
    ["an unknown type", JSON.stringify({ id: "1", topic: "t", type: "boom", payload: {} })],
    ["a missing id", JSON.stringify({ topic: "t", type: "changed", payload: {} })],
    ["a missing payload", JSON.stringify({ id: "1", topic: "t", type: "changed" })],
  ])("returns null for %s", (_name, data) => {
    expect(parseLiveEvent(data)).toBeNull();
  });
});
