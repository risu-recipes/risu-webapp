import type { DietaryNeeds } from "@risu/shared/foods/dietaryNeeds";
import { request } from "./client";

export async function getDietaryNeeds(): Promise<DietaryNeeds> {
  return (await request<{ dietaryNeeds: DietaryNeeds }>("/me/dietary-needs")).dietaryNeeds;
}

export async function saveDietaryNeeds(needs: DietaryNeeds): Promise<DietaryNeeds> {
  return (await request<{ dietaryNeeds: DietaryNeeds }>("/me/dietary-needs", { method: "PUT", body: needs })).dietaryNeeds;
}
