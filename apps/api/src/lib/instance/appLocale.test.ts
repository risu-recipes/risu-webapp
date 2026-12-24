import { describe, expect, it } from "bun:test";
import { appLocaleOf } from "./appLocale";

describe("appLocaleOf", () => {
  it("prefers the recipient's language, then the instance default, then English", () => {
    expect(appLocaleOf("de", "en")).toBe("de");
    expect(appLocaleOf("de-AT", "en")).toBe("de");
    expect(appLocaleOf(null, "de")).toBe("de");
    expect(appLocaleOf("fr", "de")).toBe("de");
    expect(appLocaleOf("fr", "es")).toBe("en");
    expect(appLocaleOf(undefined, "EN")).toBe("en");
  });
});
