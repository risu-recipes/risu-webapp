import { describe, expect, it } from "vitest";
import { sortLabels } from "./sortLabels";

const labels = (...texts: string[]) => texts.map((text, index) => ({ id: `l${index}`, text }));
const texts = (sorted: Array<{ text: string }>) => sorted.map((label) => label.text);

describe("sortLabels", () => {
  it("sorts by text, whatever the case", () => {
    expect(texts(sortLabels(labels("To try", "new", "Needs work", "Verified"), "en-GB"))).toEqual(["Needs work", "new", "To try", "Verified"]);
  });

  it("puts umlauts with their letter in German", () => {
    expect(texts(sortLabels(labels("Zügig", "Überarbeiten", "Neu", "Ausprobieren", "Bewährt"), "de-DE"))).toEqual(["Ausprobieren", "Bewährt", "Neu", "Überarbeiten", "Zügig"]);
  });

  it("counts numbers as numbers and keeps labels with the same text in a stable order", () => {
    expect(texts(sortLabels(labels("10 minutes", "2 minutes"), "en-GB"))).toEqual(["2 minutes", "10 minutes"]);
    const same = [{ id: "b", text: "Quick" }, { id: "a", text: "quick" }];
    expect(sortLabels(same, "en-GB").map((label) => label.id)).toEqual(["a", "b"]);
  });

  it("leaves the given list as it is", () => {
    const given = labels("b", "a");
    sortLabels(given, "en-GB");
    expect(texts(given)).toEqual(["b", "a"]);
  });
});
