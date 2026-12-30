import { describe, expect, it } from "bun:test";
import { linkIn } from "./linkIn";

const link = "https://example.test/soup?a=1";

describe("linkIn", () => {
  it.each([link, `${link} for 4 people`, `Make this:\n${link}`])("finds the link in %s", (text) => {
    expect(linkIn(text)).toBe(link);
  });

  it.each([[`Cook ${link}.`, link], [`Soup (${link}), please`, link], ["https://example.test/Soup_(dish)", "https://example.test/Soup_(dish)"]])("leaves out what ends the sentence in %s", (text, found) => {
    expect(linkIn(text)).toBe(found);
  });

  it.each(["Leek soup", `${link} ${link}`, `${"2 leeks, sliced. ".repeat(30)}${link}`])("takes the text itself otherwise", (text) => {
    expect(linkIn(text)).toBeUndefined();
  });
});
