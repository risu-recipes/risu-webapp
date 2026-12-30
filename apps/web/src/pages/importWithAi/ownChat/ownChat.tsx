import type { FC } from "react";
import type { OpenRecipe } from "../useImportedRecipe";
import { Button, Card, FieldError, Label, TextArea, TextField } from "@heroui/react";
import { Copy } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { SubPage } from "@/components/layouts/subPage/subPage";
import { withoutCodeFence } from "@/pages/addRecipe/utils/recipeJson";
import { readClipboard } from "@/utils/clipboard";
import { copyAiInstructions } from "@/utils/recipeUtils/aiInstructions";

/** Without a key on the server: instructions for any AI chat, whose answer is pasted back */
export const OwnChat: FC<{ onRecipe: OpenRecipe }> = ({ onRecipe }) => {
  const { t } = useTranslation("ai");
  /** Null until an answer could not be taken from the clipboard as it is */
  const [answer, setAnswer] = useState<string | null>(null);
  const [error, setError] = useState("");

  const read = (text: string) => {
    const problem = onRecipe(withoutCodeFence(text));
    if (problem === undefined) return;
    setAnswer(text);
    setError(problem);
  };

  const paste = async () => {
    const text = await readClipboard();
    if (text) read(text);
    else setAnswer("");
  };

  return (
    <SubPage title={t("import.title")} pageFooter={false}>
      <div className="flex flex-col gap-1">
        <h2 className="section-title">{t("ownChat.title")}</h2>
        <p className="hint">{t("ownChat.hint")}</p>
      </div>
      <Card>
        <Card.Content className="flex flex-col gap-6">
          <div className="flex flex-col gap-3">
            <div>
              <h3 className="row-title">{t("ownChat.copyTitle")}</h3>
              <p className="hint">{t("ownChat.copyHint")}</p>
            </div>
            <Button variant="primary" fullWidth onPress={() => void copyAiInstructions({ success: t("ownChat.copied"), failure: t("ownChat.copyFailed") })}>
              <Copy />
              {t("ownChat.copy")}
            </Button>
          </div>
          <div className="flex flex-col gap-3">
            <div>
              <h3 className="row-title">{t("ownChat.pasteTitle")}</h3>
              <p className="hint">{t("ownChat.pasteHint")}</p>
            </div>
            {answer === null
              ? <Button variant="secondary" fullWidth onPress={() => void paste()}>{t("ownChat.paste")}</Button>
              : (
                  <>
                    <TextField
                      fullWidth
                      autoFocus
                      value={answer}
                      onChange={(text) => {
                        setAnswer(text);
                        setError("");
                      }}
                      isInvalid={!!error}
                    >
                      <Label>{t("ownChat.answer")}</Label>
                      <TextArea rows={8} spellCheck={false} />
                      <FieldError>{error}</FieldError>
                    </TextField>
                    <Button variant="secondary" fullWidth isDisabled={!answer.trim()} onPress={() => read(answer)}>{t("ownChat.show")}</Button>
                  </>
                )}
          </div>
        </Card.Content>
      </Card>
    </SubPage>
  );
};
