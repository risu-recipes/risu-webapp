import type { FC } from "react";
import type { AiMessage as AiMessageData } from "@/utils/aiChat/aiChat";
import { ActionCard } from "../cards/actionCard";
import { ChangesCard } from "../cards/changesCard";
import { FoundRecipes } from "../cards/foundRecipes";
import { NewRecipeCard } from "../cards/newRecipeCard";
import { PlanCard } from "../cards/planCard";

interface AiMessageProps {
  message: AiMessageData;
  isLast: boolean;
  isOutdated: boolean;
}

export const AiMessage: FC<AiMessageProps> = ({ message, isLast, isOutdated }) => {
  const { text, found, recipe, plan, actions = [] } = message;
  return (
    <div className="flex flex-col gap-4">
      {text && <p className="whitespace-pre-line">{text}</p>}
      {plan && plan.meals.length > 0 && <PlanCard messageId={message.id} plan={plan} isOutdated={isOutdated} />}
      {found.length > 0 && <FoundRecipes recipes={found} />}
      {recipe && (recipe.of
        ? <ChangesCard messageId={message.id} content={recipe.content} of={recipe.of} saved={recipe.saved} isOutdated={isOutdated} />
        : <NewRecipeCard messageId={message.id} recipe={recipe} isLast={isLast} />)}
      {actions.map((action) => <ActionCard key={action.id} messageId={message.id} action={action} isLast={isLast} />)}
    </div>
  );
};
