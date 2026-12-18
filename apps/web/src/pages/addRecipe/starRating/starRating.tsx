import type { FC } from "react";
import { Button } from "@heroui/react";
import { Star } from "lucide-react";
import { useTranslation } from "react-i18next";
import { nextRating } from "../utils/editorInput";

interface StarRatingProps {
  value: number;
  onChange: (value: number) => void;
}

/** Five tappable stars; tapping the current value clears the rating. */
export const StarRating: FC<StarRatingProps> = ({ value, onChange }) => {
  const { t } = useTranslation("editor");
  return (
    <div className="flex">
      {[1, 2, 3, 4, 5].map((star) => (
        <Button
          key={star}
          isIconOnly
          variant="ghost"
          size="sm"
          aria-label={t("times.stars", { count: star })}
          onPress={() => onChange(nextRating(value, star))}
        >
          <Star
            className={`size-5 ${star <= value ? "text-accent-ink" : "text-muted"}`}
            fill={star <= value ? "currentColor" : "none"}
          />
        </Button>
      ))}
    </div>
  );
};
