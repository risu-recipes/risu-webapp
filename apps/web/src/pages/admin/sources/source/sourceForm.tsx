import type { AdminSource, SourceProblem } from "@risu/shared/source";
import type { FC, FormEvent } from "react";
import { Button, Card, Form } from "@heroui/react";
import { Trash2 } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { deleteSource, updateSource } from "@/api/sources";
import { ConfirmDialog } from "@/components/dialogs/confirmDialog/confirmDialog";
import { LeaveDialog } from "@/components/dialogs/discardDialog/leaveDialog";
import { SwitchRow } from "@/components/fields/switchRow/switchRow";
import { ActionFooter } from "@/components/layouts/actionFooter/actionFooter";
import { SubPage } from "@/components/layouts/subPage/subPage";
import { Notice } from "@/components/states/notice/notice";
import { useFormGuard } from "@/hooks/useFormGuard";
import { useToastAction } from "@/hooks/useToastAction";
import { ApiKeyField } from "../apiKeyField";
import { SourceFacts } from "./sourceFacts";

const FORM_ID = "source-form";

const problemText = {
  source_unreachable: "errors.unreachable",
  source_unreadable: "errors.unreadable",
  source_key_refused: "errors.keyRefused",
} as const satisfies Record<SourceProblem, string>;

interface SourceFormProps {
  source: AdminSource;
  onSaved: () => void;
}

export const SourceForm: FC<SourceFormProps> = ({ source, onSaved }) => {
  const { t } = useTranslation("sources");
  const navigate = useNavigate();
  const [isShown, setIsShown] = useState(source.isShown);
  const [apiKey, setApiKey] = useState("");
  const [isRemoving, setIsRemoving] = useState(false);
  const { isPending, run } = useToastAction();
  const newKey = apiKey.trim();
  const isDirty = isShown !== source.isShown || newKey !== "";
  const guard = useFormGuard(isDirty);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!isDirty) return;
    if (await run(() => updateSource(source.key, { isShown, ...(newKey && { apiKey: newKey }) }), { success: t("page.saved"), failure: t("page.saveFailed") })) {
      setApiKey("");
      onSaved();
    }
  };
  const remove = async () => {
    if (await run(() => deleteSource(source.key), { success: t("page.removed", { name: source.name }), failure: t("page.removeFailed") })) {
      guard.allowLeaving();
      navigate("/admin/sources", { replace: true });
    }
  };

  const footer = (
    <ActionFooter>
      <Button variant="danger-soft" onPress={() => setIsRemoving(true)}>
        <Trash2 />
        {t("page.remove")}
      </Button>
      <Button type="submit" form={FORM_ID} variant="primary" className="flex-1" isPending={isPending}>{t("page.save")}</Button>
    </ActionFooter>
  );
  return (
    <SubPage pageFooter={false} title={source.name} backTo="/admin/sources" footer={footer}>
      {source.problem && !source.isUpdating && <Notice status="warning" title={t("page.problemTitle")}>{t(problemText[source.problem])}</Notice>}
      <Form id={FORM_ID} className="flex flex-col gap-6" validationBehavior="aria" onSubmit={(event) => void save(event)}>
        <Card>
          <SwitchRow label={t("page.show")} isSelected={isShown} onChange={setIsShown} />
        </Card>
        <ApiKeyField value={apiKey} onChange={setApiKey} hint={t(source.hasApiKey ? "page.keyHint" : "add.addressKeyHint")} hasKey={source.hasApiKey} />
      </Form>
      <SourceFacts source={source} />
      <ConfirmDialog isOpen={isRemoving} onClose={() => setIsRemoving(false)} title={t("page.removeTitle", { name: source.name })} confirmLabel={t("page.remove")} isPending={isPending} onConfirm={remove}>
        <p>{t("page.removeText")}</p>
      </ConfirmDialog>
      <LeaveDialog guard={guard} />
    </SubPage>
  );
};
