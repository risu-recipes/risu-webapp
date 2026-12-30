import type { FC } from "react";
import { Button } from "@heroui/react";
import { SquarePen } from "lucide-react";
import { useTranslation } from "react-i18next";
import { startNewChat } from "@/utils/aiChat/chatStore";
import { undoToast } from "@/utils/undoToast";

export const NewChatButton: FC<{ isDisabled: boolean }> = ({ isDisabled }) => {
  const { t } = useTranslation("ai");
  return (
    <Button isIconOnly variant="ghost" aria-label={t("chat.new")} isDisabled={isDisabled} onPress={() => undoToast(t("chat.newStarted"), startNewChat())}>
      <SquarePen />
    </Button>
  );
};
