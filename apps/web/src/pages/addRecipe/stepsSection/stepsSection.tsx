import type { StepCategory } from "../../../models/recipe";
import type { RecipePatch } from "../recipeEditor/useRecipeEditor";
import type { IngredientName } from "../utils/editorInput";
import type { ListChange } from "../utils/useListEditing";
import type { StepPictureControls } from "./stepPicture";
import { Button, Card } from "@heroui/react";
import { Plus } from "lucide-react";
import { memo, useCallback, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { SortableList } from "../../../components/sortableList/sortableList";
import { getGroupOffsets } from "../../../utils/recipeUtils/stepUtils";
import { useListEditing } from "../utils/useListEditing";
import { newStep, StepGroup } from "./stepGroup";
import { StepIngredientsContext } from "./stepIngredientLinks";

interface StepsSectionProps {
  stepCategories: StepCategory[];
  /** The recipe's language, for reading the times in the steps */
  language: string;
  /** The recipe's ingredients, which steps link to */
  ingredients: IngredientName[];
  pictures: StepPictureControls;
  onChange: (patch: RecipePatch) => void;
}

const newGroup = (): StepCategory => ({ name: "", steps: [newStep()] });

// Like the ingredients: stable handlers that change the groups as they are then, so unchanged groups and rows skip rendering
export const StepsSection = memo(({ stepCategories: groups, language, ingredients, pictures, onChange }: StepsSectionProps) => {
  const { t } = useTranslation("editor");
  const offsets = useMemo(() => getGroupOffsets(groups), [groups]);
  const setGroups: ListChange<StepCategory> = useCallback((change) => onChange((recipe) => ({ stepCategories: change(recipe.stepCategories) })), [onChange]);
  const groupEditing = useListEditing(setGroups, newGroup);

  return (
    <StepIngredientsContext value={ingredients}>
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
            onReorder={groupEditing.reorder}
            className="flex flex-col gap-3"
            renderItem={(group, index, handle) => (
              <StepGroup
                group={group}
                handle={handle}
                index={index}
                count={groups.length}
                offset={offsets[index]}
                language={language}
                pictures={pictures}
                handlers={groupEditing}
              />
            )}
          />
          <Button
            variant="outline"
            onPress={groupEditing.add}
          >
            <Plus />
            {t("steps.addGroup")}
          </Button>
        </Card.Content>
      </Card>
    </StepIngredientsContext>
  );
});
