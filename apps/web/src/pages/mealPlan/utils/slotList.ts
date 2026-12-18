import type { MealPlanSlot } from "@risu/shared/mealPlan";
import type { MoveDirection } from "../../../utils/admin/labelOrder";
import { maxSlotNameLength, maxSlots } from "@risu/shared/mealPlan";
import { moveId } from "../../../utils/admin/labelOrder";

/** What `PUT /meal-plan/slots` takes: the whole list, existing slots by id (with the name they have), new ones without */
export type SlotsInput = { id?: string; name: string }[];

const asInput = (slots: MealPlanSlot[]): SlotsInput => slots.map(({ id, name }) => ({ id, name }));

export const canAddSlot = (slots: MealPlanSlot[]) => slots.length < maxSlots;
export const canRemoveSlot = (slots: MealPlanSlot[]) => slots.length > 1;

/** Whether the text is a name a slot can take */
export function isSlotNameValid(name: string): boolean {
  const trimmed = name.trim();
  return trimmed.length > 0 && trimmed.length <= maxSlotNameLength;
}

export function addSlot(slots: MealPlanSlot[], name: string): SlotsInput {
  return [...asInput(slots), { name: name.trim() }];
}

export function renameSlot(slots: MealPlanSlot[], id: string, name: string): SlotsInput {
  return asInput(slots).map((slot) => (slot.id === id ? { id, name: name.trim() } : slot));
}

export function removeSlot(slots: MealPlanSlot[], id: string): SlotsInput {
  return asInput(slots).filter((slot) => slot.id !== id);
}

export function moveSlot(slots: MealPlanSlot[], id: string, direction: MoveDirection): SlotsInput {
  const input = asInput(slots);
  const order = moveId(
    input.map((slot) => slot.id ?? ""),
    id,
    direction
  );
  return order.map((slotId) => input.find((slot) => slot.id === slotId)!);
}
