import { beforeEach, describe, expect, it, vi } from "vitest";
import { getNutritionProfile, removeNutritionProfile, saveNutritionProfile } from "./nutritionProfile";

const mocks = vi.hoisted(() => ({ request: vi.fn() }));

vi.mock("./client", async (importOriginal) => ({ ...(await importOriginal<typeof import("./client")>()), request: mocks.request }));

const input = { formula: null, birthYear: null, heightCm: null, weightKg: null, activity: null, goalPercent: null, ownKcal: 2000 };

describe("the nutrition profile API", () => {
  beforeEach(() => vi.clearAllMocks());

  it("reads the profile, null when there is none", async () => {
    mocks.request.mockResolvedValue({ profile: null });
    expect(await getNutritionProfile()).toBeNull();
    expect(mocks.request).toHaveBeenCalledWith("/me/nutrition-profile");
  });

  it("replaces and removes it", async () => {
    mocks.request.mockResolvedValue({ profile: { ...input, updatedAt: "2026-12-22T00:00:00.000Z" } });
    expect(await saveNutritionProfile(input)).toMatchObject({ ownKcal: 2000 });
    expect(mocks.request).toHaveBeenCalledWith("/me/nutrition-profile", { method: "PUT", body: input });
    mocks.request.mockResolvedValue(undefined);
    await removeNutritionProfile();
    expect(mocks.request).toHaveBeenLastCalledWith("/me/nutrition-profile", { method: "DELETE" });
  });
});
