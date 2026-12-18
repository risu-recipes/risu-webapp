import type { LabelIconId } from "@risu/shared/visuals";
import type { LucideIcon } from "lucide-react";
import { labelIconIds } from "@risu/shared/visuals";
import {
  BadgeCheck,
  Bookmark,
  ChefHat,
  Clock,
  Flag,
  Flame,
  Heart,
  Leaf,
  Sparkles,
  Star,
  ThumbsUp,
  Wrench,
} from "lucide-react";
import { i18n } from "../../i18n/i18n";

const LABEL_ICONS = {
  sparkles: Sparkles,
  badge: BadgeCheck,
  wrench: Wrench,
  flag: Flag,
  bookmark: Bookmark,
  star: Star,
  heart: Heart,
  flame: Flame,
  leaf: Leaf,
  thumbsUp: ThumbsUp,
  clock: Clock,
  chef: ChefHat,
} satisfies Record<LabelIconId, LucideIcon>;

/** The drawing of a label icon id; ids this app has no drawing for yet look like a flag. */
export function labelVisual(icon: string): { icon: LucideIcon } {
  return { icon: Object.hasOwn(LABEL_ICONS, icon) ? LABEL_ICONS[icon as LabelIconId] : Flag };
}

/** Every icon a label can have, named in the app language (for the picker) */
export function labelIconOptions(): { id: LabelIconId; icon: LucideIcon; label: string }[] {
  return labelIconIds.map((id) => ({ id, icon: LABEL_ICONS[id], label: i18n.t(`labels:icons.${id}`) }));
}
