import type { AiAvailability } from "@risu/shared/ai";
import type { ChangeEvent, FC, KeyboardEvent, RefObject } from "react";
import type { PlanOptionsState } from "../planOptions/usePlanOptions";
import { Button, TextArea, TextField } from "@heroui/react";
import { aiImportLimits } from "@risu/shared/ai";
import { ArrowUp, Plus, Square } from "lucide-react";
import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { ActionFooter } from "@/components/layouts/actionFooter/actionFooter";
import { isPlainEnter } from "@/pages/addRecipe/utils/editorInput";
import { filesToSend } from "@/pages/importWithAi/aiForm/filesToSend";
import { usePickedFiles } from "@/pages/importWithAi/aiForm/usePickedFiles";
import { attachToChat, sendToAi, setChatText, stopAi, useChat } from "@/utils/aiChat/chatStore";
import { AttachedFiles } from "./attachedFiles";
import { AttachedRecipeChip } from "./attachedRecipeChip";
import { placeholderOf } from "./placeholderOf";

const doubleTapMs = 500;

interface ComposerProps {
  ai: Extract<AiAvailability, { available: true }>;
  filesRef: RefObject<HTMLInputElement | null>;
  /** While its options are shown */
  planning?: Pick<PlanOptionsState, "request" | "canSend" | "setFromScratch">;
  isUsedUp: boolean;
}

export const Composer: FC<ComposerProps> = ({ ai, filesRef, planning, isUsedUp }) => {
  const { t } = useTranslation("ai");
  const { messages, attached, waiting, text } = useChat();
  const { files, add, remove, clear } = usePickedFiles();
  const placeholder = t(planning ? "chat.plan.wishes" : placeholderOf(messages, attached !== null));
  const canSend = !waiting && !isUsedUp && (planning ? planning.canSend : text.trim() !== "" || files.length > 0);

  const send = async () => {
    if (!canSend) return;
    if (planning) {
      // Not remembered, as it replaces meals
      if (await sendToAi(text, { plan: planning.request ?? undefined })) planning.setFromScratch(false);
      return;
    }
    const isAnswered = await sendToAi(text, { files: { count: files.length, load: () => filesToSend(files.map(({ file }) => file)) } });
    // Otherwise they stay, to try again
    if (isAnswered) clear();
  };

  // Send and Stop share a place, so the second tap of a double tap would take back the first
  const pressedRef = useRef({ isStop: false, at: 0 });
  const press = (isStop: boolean) => {
    if (pressedRef.current.isStop !== isStop && Date.now() - pressedRef.current.at < doubleTapMs) return;
    pressedRef.current = { isStop, at: Date.now() };
    if (isStop) stopAi();
    else void send();
  };

  const pick = (event: ChangeEvent<HTMLInputElement>) => {
    const picked = [...(event.target.files ?? [])];
    // So that picking the same file again counts as a change
    event.target.value = "";
    if (picked.length > 0) add(picked);
  };

  const sendOnEnter = (event: KeyboardEvent) => {
    // Enter also ends a word in Japanese or Chinese
    if (!isPlainEnter(event) || event.nativeEvent.isComposing) return;
    event.preventDefault();
    void send();
  };

  return (
    <ActionFooter>
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        {attached && <AttachedRecipeChip recipe={attached} onRemove={() => attachToChat(null)} />}
        {files.length > 0 && !waiting && !planning && <AttachedFiles files={files} onRemove={remove} />}
        <div className="flex items-end gap-2">
          {ai.readsImages && !planning && (
            <>
              <Button isIconOnly variant="secondary" aria-label={t(ai.readsPdf ? "chat.addFile" : "chat.addPhoto")} isDisabled={waiting !== null} onPress={() => filesRef.current?.click()}>
                <Plus />
              </Button>
              <input ref={filesRef} type="file" accept={ai.readsPdf ? "image/*,application/pdf" : "image/*"} multiple hidden aria-label={t("form.files")} onChange={pick} />
            </>
          )}
          <TextField aria-label={t("chat.message")} className="min-w-0 flex-1" value={text} onChange={setChatText} maxLength={aiImportLimits.textLength}>
            <TextArea rows={1} className="chat-input" placeholder={placeholder} enterKeyHint="send" onKeyDown={sendOnEnter} />
          </TextField>
          {waiting
            ? <Button isIconOnly variant="secondary" aria-label={t("chat.stop")} onPress={() => press(true)}><Square /></Button>
            : <Button isIconOnly variant="primary" aria-label={t("chat.send")} isDisabled={!canSend} onPress={() => press(false)}><ArrowUp /></Button>}
        </div>
      </div>
    </ActionFooter>
  );
};
