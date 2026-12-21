import type { FC } from "react";
import type { RecipeDraft } from "../../../models/recipe";
import type { StepPictureControls } from "./stepPicture";
import { Button, Card } from "@heroui/react";
import { Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { SortableList } from "../../../components/sortableList/sortableList";
import { moveAt, moveTo, removeAt, replaceAt } from "../../../utils/listOps";
import { getAllIngredients } from "../../../utils/recipeUtils/recipeHelpers";
import { getGroupOffsets } from "../../../utils/recipeUtils/stepUtils";
import { newStep, StepGroup } from "./stepGroup";

interface StepsSectionProps {
  recipe: RecipeDraft;
  pictures: StepPictureControls;
  onChange: (patch: Partial<RecipeDraft>) => void;
}

export const StepsSection: FC<StepsSectionProps> = ({ recipe, pictures, onChange }) => {
  const { t } = useTranslation("editor");
  const groups = recipe.stepCategories;
  const ingredients = getAllIngredients(recipe);
  const offsets = getGroupOffsets(groups);
  const setGroups = (stepCategories: typeof groups) => onChange({ stepCategories });

  return (
    <Card>
      <Card.Header>
        <Card.Title>{t("steps.title")}</Card.Title>
        <Card.Description>{t("steps.timerHint")}</Card.Description>
      </Card.Header>
      <Card.Content className="flex flex-col gap-3">
        {/* Groups have no id of their own, so the position is the id: the rows keep their place while the data moves */}
        <SortableList
          items={groups}
          getId={(_group, index) => `group-${index}`}
          getName={(group, index) => group.name || t("groups.unnamed", { number: index + 1 })}
          onReorder={(from, to) => setGroups(moveTo(groups, from, to))}
          className="flex flex-col gap-3"
          renderItem={(group, index, handle) => (
            <StepGroup
              group={group}
              handle={handle}
              index={index}
              count={groups.length}
              offset={offsets[index]}
              language={recipe.language}
              ingredients={ingredients}
              pictures={pictures}
              onChange={(next) => setGroups(replaceAt(groups, index, next))}
              onMove={(up) => setGroups(moveAt(groups, index, up))}
              onRemove={() => setGroups(removeAt(groups, index))}
            />
          )}
        />
        <Button
          variant="outline"
          onPress={() => setGroups([...groups, { name: "", steps: [newStep()] }])}
        >
          <Plus />
          {t("steps.addGroup")}
        </Button>
      </Card.Content>
    </Card>
  );
};
