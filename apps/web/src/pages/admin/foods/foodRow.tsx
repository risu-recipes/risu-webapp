import type { AdminFoodSummary } from "@risu/shared/foods/foodApi";
import type { FoodLanguageCode } from "@risu/shared/foods/foodLanguage";
import type { FC } from "react";
import { Chip, ListBox } from "@heroui/react";
import { fallbackFoodLanguage } from "@risu/shared/foods/foodLanguage";
import { foodNameIn } from "@risu/shared/foods/search";
import { ChevronRight } from "lucide-react";
import { useTranslation } from "react-i18next";
import { aisleIcons } from "../../../utils/foods/aisleIcons";

interface FoodRowProps {
  food: AdminFoodSummary;
  /** The app language, which the food is shown in */
  language: FoodLanguageCode;
}

/** One food in the list, a link to its page: aisle icon, name, and whether it is the admin's own or changed */
export const FoodRow: FC<FoodRowProps> = ({ food, language }) => {
  const { t } = useTranslation("foods");
  const Icon = aisleIcons[food.aisle];
  const name = foodNameIn(food, language);
  // One more name helps: the one a search found, else the English one, which every admin's list has in common
  const other = food.alsoKnownAs ?? foodNameIn(food, fallbackFoodLanguage);
  return (
    <ListBox.Item id={food.id} textValue={name} href={`/admin/foods/${encodeURIComponent(food.id)}`}>
      <Icon className="text-muted size-5 shrink-0" aria-hidden />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex items-center gap-2">
          <span className="row-title truncate">{name}</span>
          {food.status === "own" && <Chip size="sm" variant="soft" color="accent">{t("list.own")}</Chip>}
          {food.status === "changed" && <Chip size="sm" variant="soft">{t("list.changed")}</Chip>}
          {food.deleted && <Chip size="sm" variant="soft" color="danger">{t("list.deleted")}</Chip>}
        </span>
        {other !== name && <span className="hint truncate">{other}</span>}
      </div>
      <ChevronRight className="list-chevron" aria-hidden />
    </ListBox.Item>
  );
};
