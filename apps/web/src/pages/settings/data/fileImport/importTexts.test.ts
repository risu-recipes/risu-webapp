import { describe, expect, it } from "vitest";
import { i18n } from "@/i18n/i18n";
import { previewOf } from "@/test/importFixtures";
import { formatList, formatName, sourceLine, titleList } from "./importTexts";

const t = i18n.getFixedT("en", "settings");

describe("import texts", () => {
  it("name the formats, also one this app does not know yet", () => {
    expect(formatName(t, "mealie")).toBe("Mealie");
    expect(formatName(t, "cookmate")).toBe("Recipes");
    expect(formatList(t, ["risu-export", "mealie", "paprika"])).toBe("Risu export (.zip), Mealie and Paprika (.paprikarecipes)");
  });

  it("show the first titles and how many more", () => {
    expect(titleList(t, ["A", "B"])).toBe("A and B");
    expect(titleList(t, ["A", "B", "C", "D", "E"])).toBe("A, B, C and 2 more");
  });

  it("say what the file is, from whom and when", () => {
    expect(sourceLine(t, previewOf())).toBe("Risu export of Mia, 21 Dec 2026 · 18\u00A0MB");
    expect(sourceLine(t, previewOf({ format: "paprika", source: { name: null, exportedAt: null }, sizeBytes: 2_500_000 }))).toBe("Paprika · 2.5\u00A0MB");
  });
});
