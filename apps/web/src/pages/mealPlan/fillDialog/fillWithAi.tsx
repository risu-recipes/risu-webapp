import type { FC } from "react";
import { Card, ListBox } from "@heroui/react";
import { Bot } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { SettingsRow } from "@/components/lists/settingsRow/settingsRow";
import { useHasAi } from "@/hooks/useAi";
import { planInChat } from "@/utils/aiChat/chatStore";

/** Only where the server has AI */
export const FillWithAi: FC = () => {
  const { t } = useTranslation("mealPlan");
  const navigate = useNavigate();
  const open = () => {
    planInChat();
    void navigate("/ai-chat");
  };
  return useHasAi()
    ? (
        <Card className="list-card">
          <ListBox aria-label={t("fill.withAi")}>
            <SettingsRow id="ai" icon={<Bot />} title={t("fill.withAi")} description={t("fill.withAiHint")} onPress={open} />
          </ListBox>
        </Card>
      )
    : null;
};
