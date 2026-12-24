import type { ShoppingRecipeGroup } from "@risu/shared/shopping";
import type { FC } from "react";
import { Card, ListBox } from "@heroui/react";
import { Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { ResponsiveDialog } from "../../../components/responsiveDialog/responsiveDialog";
import { ServingsField } from "../../../components/servingsField/servingsField";
import { SettingsRow } from "../../../components/settingsRow/settingsRow";
import { multiplierToServings, scalingOf, servingsToMultiplier } from "../../../utils/recipeUtils/ingredientAmount";

interface GroupSheetProps {
  group: ShoppingRecipeGroup;
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  onRemove: () => void;
  onMultiplierChange: (multiplier: number) => void;
}

/** Sheet behind the ⋯ of a recipe on the list: the servings to shop for, which apply at once, and the red row that takes it off. */
export const GroupSheet: FC<GroupSheetProps> = ({ group, isOpen, onOpenChange, onRemove, onMultiplierChange }) => {
  const { t } = useTranslation("shopping");
  const { amountsTo, recipeTitle } = group;
  const scaling = scalingOf(amountsTo);
  const label = t(scaling.isFactor ? "group.factor" : "group.servings");
  // "Servings 4 servings" would say it twice; "Servings 12 cookies" would not
  const isServings = amountsTo.unit.toLowerCase() === label.toLowerCase();
  return (
    <ResponsiveDialog isOpen={isOpen} onOpenChange={onOpenChange} title={recipeTitle}>
      <ResponsiveDialog.Body className="flex flex-col gap-4">
        <Card className="list-card">
          <div className="list-row min-h-14 justify-between px-4 py-2.5">
            <span className="row-title text-foreground">{label}</span>
            <ServingsField
              label={label}
              servings={multiplierToServings(group.amountMultiplier, scaling.base)}
              unit={scaling.isFactor || isServings ? undefined : amountsTo.unit}
              prefix={scaling.isFactor ? "×" : undefined}
              minValue={scaling.minValue}
              step={scaling.step}
              onChange={(servings) => {
                const multiplier = servingsToMultiplier(servings, scaling.base);
                if (multiplier !== undefined) onMultiplierChange(multiplier);
              }}
            />
          </div>
        </Card>
        <Card className="list-card">
          <ListBox aria-label={t("group.remove")}>
            <SettingsRow
              id="remove"
              variant="danger"
              icon={<Trash2 />}
              title={t("group.remove")}
              onPress={() => {
                onOpenChange(false);
                onRemove();
              }}
            />
          </ListBox>
        </Card>
      </ResponsiveDialog.Body>
    </ResponsiveDialog>
  );
};
