import type { FC } from "react";
import { BotOff } from "lucide-react";
import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { getAi } from "@/api/ai";
import { SubPage } from "@/components/layouts/subPage/subPage";
import { InlineLoading } from "@/components/loading/inlineLoading";
import { ErrorState } from "@/components/states/errorState/errorState";
import { Notice } from "@/components/states/notice/notice";
import { PageState } from "@/components/states/pageState/pageState";
import { useAsync } from "@/hooks/useAsync";
import { sendToAi, useChat } from "@/utils/aiChat/chatStore";
import { ChatStart } from "./chatStart";
import { Composer } from "./composer/composer";
import { MessageList } from "./messages/messageList";
import { NewChatButton } from "./newChatButton";

export const AiChat: FC = () => {
  const { t } = useTranslation("ai");
  const { messages, waiting, attached, problem } = useChat();
  // Every answer counts towards the limit
  const { data: ai, error, retry } = useAsync(getAi, messages.length);
  const filesRef = useRef<HTMLInputElement>(null);
  const isEmpty = messages.length === 0 && !waiting;

  if (error) return <ErrorState onRetry={retry} />;
  if (ai && !ai.available) return <PageState icon={BotOff} title={t("chat.unavailable")}>{t("chat.unavailableHint")}</PageState>;
  const isUsedUp = ai !== undefined && ai.used >= ai.monthlyLimit;

  return (
    <SubPage
      title={t("chat.title")}
      pageFooter={false}
      headerEnd={<NewChatButton isDisabled={isEmpty && !attached} />}
      footer={ai && <Composer ai={ai} filesRef={filesRef} isUsedUp={isUsedUp} />}
    >
      {!isEmpty && <MessageList messages={messages} waiting={waiting} />}
      {!ai && isEmpty && <InlineLoading />}
      {ai && isEmpty && !attached && <ChatStart ai={ai} onPhoto={() => filesRef.current?.click()} onAsk={(text) => void sendToAi(text)} isDisabled={isUsedUp} />}
      {problem && <Notice status="danger">{problem}</Notice>}
      {isUsedUp && <Notice status="warning">{t("limitReached")}</Notice>}
    </SubPage>
  );
};
