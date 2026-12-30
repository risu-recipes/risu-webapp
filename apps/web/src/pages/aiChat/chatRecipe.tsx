import type { FC } from "react";
import { useState } from "react";
import { Navigate, useParams } from "react-router";
import { getRecipe } from "@/api/recipes";
import { useAuth } from "@/contexts/authContext";
import { attachedRecipe } from "@/utils/aiChat/aiChat";
import { markSaved, useChat } from "@/utils/aiChat/chatStore";
import { ImportedRecipe } from "../importWithAi/importedRecipe";

/** A recipe of the chat to read, edit and save */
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
  return <ImportedRecipe recipe={recipe.content} estimated={[]} chat={{ createId: messageId, onSaved: async (id) => markSaved(messageId, attachedRecipe(await getRecipe(id), viewerId)) }} />;
};
