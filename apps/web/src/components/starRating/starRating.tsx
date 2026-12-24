import type { FC } from "react";
import { Button } from "@heroui/react";
import { Star } from "lucide-react";
import { useTranslation } from "react-i18next";

const STARS = [1, 2, 3, 4, 5];

interface StarRatingProps {
  /** The stars given; null for none */
  value: number | null;
  onChange: (stars: number) => void;
  isDisabled?: boolean;
}

/** Five stars to tap (the editor and the community rating); the star of the current value is shown pressed. */
export const StarRating: FC<StarRatingProps> = ({ value, onChange, isDisabled }) => {
  const { t } = useTranslation("common");
  return (
    // One control: the stars stay together, unlike other icon buttons
    <div role="group" aria-label={t("starRating.label")} className="flex gap-0">
      {STARS.map((stars) => (
        <Button
          key={stars}
          isIconOnly
          size="sm"
          variant="ghost"
          isDisabled={isDisabled}
          aria-label={t("starRating.stars", { count: stars })}
          aria-pressed={stars === value}
          onPress={() => onChange(stars)}
        >
          <Star
            className={`size-5 ${value !== null && stars <= value ? "text-accent-ink" : "text-muted"}`}
            fill={value !== null && stars <= value ? "currentColor" : "none"}
          />
        </Button>
      ))}
    </div>
  );
};
