import { instanceSettingsPatchSchema, instanceSettingsSchema } from "./instance";

describe("instanceSettingsSchema", () => {
  const valid = { instanceName: "Home", defaultLanguage: "en", registration: "invite", publicContent: false };

  it("accepts valid settings", () => {
    expect(instanceSettingsSchema.parse(valid)).toEqual(valid);
  });

  it("rejects an unknown registration mode, an empty name and extra keys", () => {
    expect(instanceSettingsSchema.safeParse({ ...valid, registration: "everyone" }).success).toBe(false);
    expect(instanceSettingsSchema.safeParse({ ...valid, instanceName: " " }).success).toBe(false);
    expect(instanceSettingsSchema.safeParse({ ...valid, extra: 1 }).success).toBe(false);
  });
});

describe("instanceSettingsPatchSchema", () => {
  it("takes any subset but not an empty patch", () => {
    expect(instanceSettingsPatchSchema.safeParse({ publicContent: true }).success).toBe(true);
    expect(instanceSettingsPatchSchema.safeParse({}).success).toBe(false);
  });
});
