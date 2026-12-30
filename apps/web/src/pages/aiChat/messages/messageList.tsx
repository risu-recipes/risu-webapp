import type { ChatMessage, UserMessage as UserMessageData } from "@/utils/aiChat/aiChat";
import { Spinner } from "@heroui/react";
import { memo, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { isOutdated } from "@/utils/aiChat/aiChat";
import { AiMessage } from "./aiMessage";
import { UserMessage } from "./userMessage";

interface MessageListProps {
  messages: ChatMessage[];
  waiting: UserMessageData | null;
}

/** Typing the next message renders the page again, and long chats are many cards */
export const MessageList = memo(({ messages, waiting }: MessageListProps) => {
  const { t } = useTranslation("ai");
  const lastId = waiting?.id ?? messages.at(-1)?.id;
  useEffect(() => {
    // In braces, since newer browsers return a promise here
    window.scrollTo({ top: document.documentElement.scrollHeight });
  }, [lastId]);

  return (
    <div role="log" aria-label={t("chat.title")} className="flex flex-col gap-4">
      {messages.map((message) => (message.role === "user"
        ? <UserMessage key={message.id} message={message} />
        : <AiMessage key={message.id} message={message} isLast={message.id === lastId} isOutdated={isOutdated(messages, message.id)} />))}
      {waiting && (
        <>
          <UserMessage message={waiting} />
          <p className="text-muted flex items-center gap-2">
            <Spinner size="sm" aria-hidden />
            {t("chat.thinking")}
          </p>
        </>
      )}
    </div>
  );
});
