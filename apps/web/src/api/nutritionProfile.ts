import type { NutritionProfile, NutritionProfileInput } from "@risu/shared/nutrition/profile";
import { request } from "./client";

/** The signed-in person's daily needs, or null when they never set them */
export async function getNutritionProfile(): Promise<NutritionProfile | null> {
  return (await request<{ profile: NutritionProfile | null }>("/me/nutrition-profile")).profile;
}

export async function saveNutritionProfile(input: NutritionProfileInput): Promise<NutritionProfile> {
  return (await request<{ profile: NutritionProfile }>("/me/nutrition-profile", { method: "PUT", body: input })).profile;
}

export async function removeNutritionProfile(): Promise<void> {
  await request("/me/nutrition-profile", { method: "DELETE" });
}
