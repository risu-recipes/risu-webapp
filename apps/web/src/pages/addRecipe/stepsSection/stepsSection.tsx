import type { StepCategory } from "../../../models/recipe";
import type { RecipePatch } from "../recipeEditor/useRecipeEditor";
import type { IngredientName } from "../utils/editorInput";
import type { ListChange } from "../utils/useListEditing";
import type { StepPictureControls } from "./stepPicture";
import { Card } from "@heroui/react";
import { memo, useCallback, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { getGroupOffsets } from "../../../utils/recipeUtils/stepUtils";
import { AddGroupButton } from "../editorGroup/editorGroup";
import { EditorSection } from "../editorSection/editorSection";
import { hasNoSteps } from "../utils/editorRecipe";
import { atLeastOne, groupKey, useGroups } from "../utils/useGroups";
import { StepGroup } from "./stepGroup";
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

const newGroup = (): StepCategory => ({ name: "", steps: [] });
const noGroups = [newGroup()];

// Like the ingredients: stable handlers that change the groups as they are then, so unchanged groups and rows skip rendering
export const StepsSection = memo(({ stepCategories, language, ingredients, pictures, onChange }: StepsSectionProps) => {
  const { t } = useTranslation("editor");
  const groups = atLeastOne(stepCategories, noGroups);
  const offsets = useMemo(() => getGroupOffsets(groups), [groups]);
  const setGroups: ListChange<StepCategory> = useCallback((change) => onChange((recipe) => ({ stepCategories: change(atLeastOne(recipe.stepCategories, noGroups)) })), [onChange]);
  const { editing, naming, adding } = useGroups(groups, setGroups, newGroup, (group) => hasNoSteps(group, (id) => pictures.srcFor(id) !== null));

  return (
    <StepIngredientsContext value={ingredients}>
      <EditorSection title={t("steps.title")}>
        <Card className="gap-2">
          {groups.map((group, index) => (
            <StepGroup
              key={groupKey(index)}
              group={group}
              index={index}
              count={groups.length}
              isNaming={naming === index}
              offset={offsets[index]!}
              language={language}
              pictures={pictures}
              editing={editing}
              end={index === groups.length - 1 ? <AddGroupButton adding={adding} /> : undefined}
            />
          ))}
        </Card>
      </EditorSection>
    </StepIngredientsContext>
  );
});
