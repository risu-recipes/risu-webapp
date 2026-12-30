import type { FC } from "react";
import { buttonVariants } from "@heroui/react";
import { MessageCircle } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { useHasAi } from "@/hooks/useAi";

/** Only where the server has AI */
export const AiChatLink: FC = () => {
  const { t } = useTranslation("ai");
  return useHasAi()
    ? (
        <Link to="/ai-chat" aria-label={t("chat.title")} className={`${buttonVariants({ isIconOnly: true, variant: "secondary" })} shrink-0`}>
          <MessageCircle />
        </Link>
      )
    : null;
};
