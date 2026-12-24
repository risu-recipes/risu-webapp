import type { FoodNameEntry } from "@risu/shared/foods/foodApi";
import type { FoodAisle } from "@risu/shared/foods/foodData";
import type { FC } from "react";
import { Avatar } from "@heroui/react";
import { foodPictureName } from "@risu/shared/foods/search";
import { Shapes } from "lucide-react";
import { aisleIcons } from "@/utils/foods/aisleIcons";
import { getIngredientImage } from "@/utils/foods/getIngredientImage";

interface FoodAvatarProps {
  /** The picture; null for none */
  src?: string | null;
  /**
   * The aisle of the linked food: its icon stands in while the picture loads or when there is none, so a linked
   * ingredient never looks unlinked. Left out for an ingredient without a food, which gets the neutral Shapes icon.
   */
  aisle?: FoodAisle;
  /** A food of the list, in place of `src` and `aisle`: its picture and its aisle's icon */
  food?: Pick<FoodNameEntry, "names" | "image" | "aisle">;
  alt?: string;
  size?: "sm" | "md";
  className?: string;
}

/** The small picture of an ingredient or a food, with its aisle's icon (or Shapes, unlinked) on the same tile instead */
export const FoodAvatar: FC<FoodAvatarProps> = ({ src: ownSrc = null, aisle: ownAisle, food, alt = "", size = "sm", className }) => {
  const src = food ? getIngredientImage(foodPictureName(food)) : ownSrc;
  const aisle = food?.aisle ?? ownAisle;
  const Icon = aisle ? aisleIcons[aisle] : Shapes;
  return (
    <Avatar size={size} className={["food-avatar", className].filter(Boolean).join(" ")} data-aisle={aisle}>
      {/* The picture is another site's, which need not learn the address of this server */}
      {src && <Avatar.Image src={src} alt={alt} referrerPolicy="no-referrer" className="object-contain" />}
      <Avatar.Fallback>
        <Icon aria-hidden className={aisle ? "food-avatar__aisle" : undefined} />
      </Avatar.Fallback>
    </Avatar>
  );
};
