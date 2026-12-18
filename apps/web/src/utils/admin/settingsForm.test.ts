import type { InstanceSettings } from "@risu/shared/instance";
import { describe, expect, it } from "vitest";
import { settingsPatch, validateInstanceName } from "./settingsForm";

const saved: InstanceSettings = { instanceName: "Kitchen", defaultLanguage: "en", registration: "invite", publicContent: false };

describe("settingsPatch", () => {
  it("is null when nothing changed", () => {
    expect(settingsPatch(saved, { ...saved })).toBeNull();
    expect(settingsPatch(saved, { ...saved, instanceName: "  Kitchen " })).toBeNull();
  });

  it("holds only what changed", () => {
    expect(settingsPatch(saved, { ...saved, registration: "closed", publicContent: true })).toEqual({ registration: "closed", publicContent: true });
    expect(settingsPatch(saved, { ...saved, instanceName: " Home ", defaultLanguage: "de" })).toEqual({ instanceName: "Home", defaultLanguage: "de" });
  });
});

describe("validateInstanceName", () => {
  it("needs a name of at most 60 characters", () => {
    expect(validateInstanceName("  ")).toBe("nameRequired");
    expect(validateInstanceName("a".repeat(61))).toBe("nameTooLong");
    expect(validateInstanceName("Home")).toBe("");
  });
});
