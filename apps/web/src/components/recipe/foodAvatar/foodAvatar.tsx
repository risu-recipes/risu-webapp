import type { FoodNameEntry } from "@risu/shared/foods/foodApi";
import type { FoodAisle } from "@risu/shared/foods/foodData";
import type { FC } from "react";
import { Avatar } from "@heroui/react";
import { foodPictureName } from "@risu/shared/foods/search";
import { Shapes } from "lucide-react";
import { aisleIcons } from "@/utils/foods/aisleIcons";
import { getIngredientImage } from "@/utils/foods/getIngredientImage";

interface FoodAvatarProps {
  src?: string | null;
  /** The aisle icon stands in without a picture, so linked never looks unlinked; no food gets Shapes */
  aisle?: FoodAisle;
  /** Use instead of `src` and `aisle`: gives the food's picture and its aisle's icon */
  food?: Pick<FoodNameEntry, "names" | "image" | "aisle">;
  alt?: string;
  size?: "sm" | "md";
  className?: string;
}

export const FoodAvatar: FC<FoodAvatarProps> = ({ src: ownSrc = null, aisle: ownAisle, food, alt = "", size = "sm", className }) => {
  const src = food ? getIngredientImage(foodPictureName(food)) : ownSrc;
  const aisle = food?.aisle ?? ownAisle;
  const Icon = aisle ? aisleIcons[aisle] : Shapes;
  return (
    <Avatar size={size} className={["food-avatar", className].filter(Boolean).join(" ")} data-aisle={aisle}>
      {/* Another site's picture, which need not learn this server's address */}
      {src && <Avatar.Image src={src} alt={alt} referrerPolicy="no-referrer" className="object-contain" />}
      <Avatar.Fallback>
        <Icon aria-hidden className={aisle ? "food-avatar__aisle" : undefined} />
      </Avatar.Fallback>
    </Avatar>
  );
};
