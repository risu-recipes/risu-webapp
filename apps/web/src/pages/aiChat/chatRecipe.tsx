import type { FC } from "react";
import { useState } from "react";
import { Navigate, useParams } from "react-router";
import { useAuth } from "@/contexts/authContext";
import { markSavedAs, useChat } from "@/utils/aiChat/chatStore";
import { RecipeEditor } from "../addRecipe/recipeEditor/recipeEditor";

/** The editor with a recipe of the chat. Nothing is lost by leaving it unchanged, as the chat keeps it */
export const ChatRecipe: FC = () => {
  const { messageId = "" } = useParams();
  const { messages } = useChat();
  const viewerId = useAuth().user?.id;
  // Saving changes the message while this page still shows it
  const [recipe] = useState(() => {
    const message = messages.find(({ id }) => id === messageId);
    return message?.role === "assistant" ? message.recipe : undefined;
  });

  if (!recipe) return <Navigate to="/ai-chat" replace />;
  if (recipe.saved) return <Navigate to={`/recipe/${recipe.saved.id}`} replace />;
  return <RecipeEditor initialRecipe={recipe.content} createId={messageId} onSaved={(id) => markSavedAs(messageId, id, viewerId)} />;
};
