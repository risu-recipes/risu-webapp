import type { AiAvailability } from "@risu/shared/ai";
import type { FC } from "react";
import { Card, ListBox } from "@heroui/react";
import { BookOpen, CalendarPlus, Camera } from "lucide-react";
import { useTranslation } from "react-i18next";
import { SettingsRow } from "@/components/lists/settingsRow/settingsRow";
import { aiReceiver } from "@/utils/aiChat/aiReceiver";
import { planInChat } from "@/utils/aiChat/chatStore";

interface ChatStartProps {
  ai: Extract<AiAvailability, { available: true }>;
  isDisabled: boolean;
  onPhoto: () => void;
  onAsk: (text: string) => void;
}

export const ChatStart: FC<ChatStartProps> = ({ ai, isDisabled, onPhoto, onAsk }) => {
  const { t } = useTranslation("ai");
  const invent = t("chat.start.invent");
  return (
    <div className="flex flex-1 flex-col justify-end gap-4">
      <h2 className="page-title px-1">{t("chat.question")}</h2>
      <Card className="list-card">
        <ListBox aria-label={t("chat.question")}>
          {ai.readsImages && <SettingsRow id="photo" icon={<Camera />} title={t("chat.start.photo")} isDisabled={isDisabled} onPress={onPhoto} />}
          <SettingsRow id="invent" icon={<BookOpen />} title={invent} isDisabled={isDisabled} onPress={() => onAsk(invent)} />
          <SettingsRow id="plan" icon={<CalendarPlus />} title={t("chat.start.plan")} isDisabled={isDisabled} onPress={() => planInChat()} />
        </ListBox>
      </Card>
      <p className="hint px-1">{t(ai.readsImages ? "form.sentTo" : "form.textsSentTo", { receiver: aiReceiver(ai.provider) })}</p>
    </div>
  );
};
