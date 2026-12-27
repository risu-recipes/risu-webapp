import type { Category } from "@risu/shared/category";
import type { ChipOption } from "@/components/fields/chipGroup/chipGroup";
import { categoryVisualOf } from "./categoryVisual";
import { tintChipProps } from "./tintChip";

export function categoryOption(category: Category): ChipOption {
  const visual = categoryVisualOf(category);
  return { id: category.id, label: category.name, icon: <visual.icon aria-hidden />, chipProps: tintChipProps(visual.tint) };
}
