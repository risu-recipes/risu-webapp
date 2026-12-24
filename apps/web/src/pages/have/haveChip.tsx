import type { FC } from "react";
import { ToggleButton } from "@heroui/react";
import { Refrigerator } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { haveView } from "./haveParams";

interface HaveChipProps {
  /** On: the list shows "What I have" with its name, and pressing it goes back to the recipes */
  isSelected: boolean;
}

/** The fridge chip of the recipe list: switches to recipes for the foods you have (`/?view=have`) */
export const HaveChip: FC<HaveChipProps> = ({ isSelected }) => {
  const { t } = useTranslation("home");
  const navigate = useNavigate();
  return (
    <ToggleButton
      isIconOnly={!isSelected}
      className="chip-toggle shrink-0"
      aria-label={isSelected ? undefined : t("have.chip")}
      isSelected={isSelected}
      onChange={() => navigate(isSelected ? "/" : `/?view=${haveView}`)}
    >
      <Refrigerator />
      {isSelected && t("have.chip")}
    </ToggleButton>
  );
};
