import type { FC } from "react";
import type { UserMessage as UserMessageData } from "@/utils/aiChat/aiChat";
import { Paperclip } from "lucide-react";
import { useTranslation } from "react-i18next";
import { ChatRecipePhoto } from "../cards/chatRecipePhoto";
import { SentPlanOptions } from "./sentPlanOptions";

export const UserMessage: FC<{ message: UserMessageData }> = ({ message: { text, files, attached, plan } }) => {
  const { t } = useTranslation("ai");
  return (
    <div className="flex flex-col items-end gap-2">
      {attached && (
        <p className="hint flex items-center gap-2">
          <ChatRecipePhoto content={attached.content} stored={attached} className="size-6 shrink-0 rounded-md" iconClassName="size-3.5" />
          {attached.ownerName === null ? attached.content.title : t("chat.titleByOwner", { title: attached.content.title, name: attached.ownerName })}
        </p>
      )}
      {plan && <SentPlanOptions request={plan} />}
      {files > 0 && (
        <p className="hint flex items-center gap-1.5">
          <Paperclip className="size-4" aria-hidden />
          {t("chat.files", { count: files })}
        </p>
      )}
      {text && <p className="chat-bubble">{text}</p>}
    </div>
  );
};
