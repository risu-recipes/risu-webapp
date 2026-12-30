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
import { PlanOptions } from "./planOptions/planOptions";
import { usePlanOptions } from "./planOptions/usePlanOptions";

export const AiChat: FC = () => {
  const { t } = useTranslation("ai");
  const { messages, waiting, attached, isPlanning, problem, asked } = useChat();
  const planOptions = usePlanOptions(isPlanning);
  const { data: ai, error, retry } = useAsync(getAi, asked);
  const filesRef = useRef<HTMLInputElement>(null);
  const isEmpty = messages.length === 0 && !waiting;

  if (error) return <ErrorState onRetry={retry} />;
  if (ai && !ai.available) return <PageState icon={BotOff} title={t("chat.unavailable")}>{t("chat.unavailableHint")}</PageState>;
  const isUsedUp = ai !== undefined && ai.used >= ai.monthlyLimit;

  return (
    <SubPage
      title={t("chat.title")}
      pageFooter={false}
      headerEnd={<NewChatButton isDisabled={isEmpty && !attached && !isPlanning} />}
      footer={ai && <Composer ai={ai} filesRef={filesRef} planning={isPlanning ? planOptions : undefined} isUsedUp={isUsedUp} />}
    >
      {!isEmpty && <MessageList messages={messages} waiting={waiting} />}
      {!ai && isEmpty && <InlineLoading />}
      {isPlanning && <PlanOptions state={planOptions} />}
      {ai && isEmpty && !attached && !isPlanning && <ChatStart ai={ai} onPhoto={() => filesRef.current?.click()} onAsk={(text) => void sendToAi(text)} isDisabled={isUsedUp} />}
      {problem && <Notice status="danger">{problem}</Notice>}
      {isUsedUp && <Notice status="warning">{t("limitReached")}</Notice>}
    </SubPage>
  );
};
