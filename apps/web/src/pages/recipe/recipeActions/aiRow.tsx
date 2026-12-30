import type { FC } from "react";
import type { Recipe } from "@/models/recipe";
import { Bot } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { SettingsRow } from "@/components/lists/settingsRow/settingsRow";
import { useAuth } from "@/contexts/authContext";
import { attachedRecipe } from "@/utils/aiChat/aiChat";
import { attachToChat } from "@/utils/aiChat/chatStore";

interface AiRowProps {
  recipe: Recipe;
  /** Closes the sheet first, then does the thing */
  then: (action: () => void) => () => void;
}

export const AiRow: FC<AiRowProps> = ({ recipe, then }) => {
  const { t } = useTranslation("ai");
  const navigate = useNavigate();
  const viewerId = useAuth().user?.id;
  const open = () => {
    attachToChat(attachedRecipe(recipe, viewerId));
    void navigate("/ai-chat");
  };
  return <SettingsRow id="ai" icon={<Bot />} title={t("chat.editRecipe")} onPress={then(open)} />;
};
