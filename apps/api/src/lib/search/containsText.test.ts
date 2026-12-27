import { Database } from "bun:sqlite";
import { describe, expect, it } from "bun:test";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { containsText } from "./containsText";

const db = drizzle(new Database(":memory:"));
const contains = (value: string, text: string) => db.values<[number]>(sql`select ${containsText(sql`${value}`, text)}`)[0]?.[0] === 1;

describe("containsText", () => {
  it.each([
    ["\u00C4pfel", "\u00E4pf"],
    ["\u00E4pfel", "\u00C4PF"],
    ["M\u00DCSLI", "m\u00FCsli"],
    ["\u0411\u041E\u0420\u0429", "\u0431\u043E\u0440\u0449"],
    ["Weeknight", "WEEK"],
    ["stra\u00DFe", "STRA\u00DF"],
  ])("finds in %s the text %s", (value, text) => {
    expect(contains(value, text)).toBe(true);
  });

  it("takes wildcards literally and tells letters with and without dots apart", () => {
    expect(contains("abc", "a_c")).toBe(false);
    expect(contains("100% vegan", "0%")).toBe(true);
    expect(contains("Apfel", "\u00E4pfel")).toBe(false);
  });

  it("takes a long text of many different letters", () => {
    const text = String.fromCodePoint(...Array.from({ length: 200 }, (_, i) => 0x430 + i));
    expect(contains(text.toUpperCase(), text)).toBeBoolean();
  });
});
