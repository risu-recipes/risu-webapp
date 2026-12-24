import type { FoodNameEntry } from "@risu/shared/foods/foodApi";
import type { FC } from "react";
import { Button } from "@heroui/react";
import { House } from "lucide-react";
import { Trans, useTranslation } from "react-i18next";
import { andList, commaList, foodInText, shortened } from "../../utils/foods/foodText";

interface StaplesLineProps {
  /** The foods always at home, in their order */
  foods: FoodNameEntry[];
  onEdit: () => void;
}

/** "Always at home: salt, pepper, olive oil and 3 more count as there" with a button to change the list */
export const StaplesLine: FC<StaplesLineProps> = ({ foods, onEdit }) => {
  const { t, i18n } = useTranslation("home");
  const { names, more } = shortened(foods.map((food) => foodInText(food, i18n.language)));
  const list = more > 0 ? t("have.staplesMore", { names: commaList(names), count: more }) : andList(names);
  return (
    <div className="flex items-center gap-2">
      <House className="staples-line__icon" aria-hidden />
      <p className="hint min-w-0 flex-1">
        <Trans t={t} i18nKey={foods.length > 0 ? "have.staples" : "have.staplesNone"} count={foods.length} values={{ list }} components={{ strong: <strong className="staples-line__lead" /> }} />
      </p>
      <Button size="sm" variant="ghost" className="shrink-0" onPress={onEdit}>{t("have.editStaples")}</Button>
    </div>
  );
};
