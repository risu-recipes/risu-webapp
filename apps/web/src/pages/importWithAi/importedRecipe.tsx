import type { FC } from "react";
import type { Imported } from "./useImportedRecipe";
import type { ChatOrigin } from "@/utils/aiChat/aiChat";
import { useState } from "react";
import { currentLanguage } from "@/i18n/i18n";
import { getDefaultRecipe } from "@/models/recipe";
import { RecipeEditor } from "../addRecipe/recipeEditor/recipeEditor";
import { RecipePreview } from "./recipePreview/recipePreview";

/** The preview first, then the editor in its place */
export const ImportedRecipe: FC<Imported & { chat?: ChatOrigin }> = ({ recipe, cover, estimated, chat }) => {
  const [isEditing, setIsEditing] = useState(false);
  const [blankRecipe] = useState(() => getDefaultRecipe(currentLanguage()));
  return isEditing
    ? <RecipeEditor initialRecipe={blankRecipe} draft={recipe} cover={cover} createId={chat?.createId} onSaved={chat?.onSaved} />
    : <RecipePreview recipe={recipe} cover={cover} estimated={estimated} chat={chat} onEdit={() => setIsEditing(true)} />;
};
