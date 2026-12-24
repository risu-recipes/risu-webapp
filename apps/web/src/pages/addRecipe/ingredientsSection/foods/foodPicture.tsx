import type { FC } from "react";
import type { FoodLink } from "./editorFoods";
import { Button } from "@heroui/react";
import { Shapes } from "lucide-react";
import { FoodAvatar } from "../../../../components/foodAvatar/foodAvatar";
import { linkedFoodOf } from "./editorFoods";

interface FoodPictureProps {
  link: FoodLink;
  label: string;
  onPress: () => void;
}

/**
 * The ingredient's picture inside its name field. Tapping it opens the food sheet without moving the caret; it is not
 * a Tab stop of its own (the ingredient's sheet has the same action for the keyboard).
 */
export const FoodPicture: FC<FoodPictureProps> = ({ link, label, onPress }) => {
  const food = linkedFoodOf(link);
  return (
    <Button
      isIconOnly
      variant="ghost"
      className="food-picture"
      data-link={link.kind}
      aria-label={label}
      preventFocusOnPress
      excludeFromTabOrder
      onPress={onPress}
    >
      {food ? <FoodAvatar key={food.id} food={food} /> : <Shapes aria-hidden className="food-picture__none" />}
    </Button>
  );
};
