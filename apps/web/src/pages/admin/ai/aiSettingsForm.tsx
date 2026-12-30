import type { AdminAi } from "@risu/shared/ai";
import type { FC } from "react";
import { Button, Card } from "@heroui/react";
import { Trash2 } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { LeaveDialog } from "@/components/dialogs/discardDialog/leaveDialog";
import { SwitchRow } from "@/components/fields/switchRow/switchRow";
import { ActionFooter } from "@/components/layouts/actionFooter/actionFooter";
import { SubPage } from "@/components/layouts/subPage/subPage";
import { useFormGuard } from "@/hooks/useFormGuard";
import { AiAccessFields } from "./aiAccessFields";
import { AiUsage } from "./aiUsage";
import { ConnectionFields } from "./connectionFields";
import { RemoveKeyDialog } from "./removeKeyDialog";
import { useAiModels } from "./useAiModels";
import { useAiSettings } from "./useAiSettings";

interface AiSettingsFormProps {
  saved: AdminAi;
  onSaved: (settings: AdminAi) => void;
}

/** Only the connection until AI is set up; who can use it and how much comes with it */
export const AiSettingsForm: FC<AiSettingsFormProps> = ({ saved, onSaved }) => {
  const { t } = useTranslation("ai");
  const settings = useAiSettings(saved, onSaved);
  const { draft, update, isDirty, isPending } = settings;
  const models = useAiModels(draft, saved.setup);
  const guard = useFormGuard(isDirty);
  const [isRemoving, setIsRemoving] = useState(false);
  const isSetUp = saved.setup !== null;

  return (
    <SubPage
      title={t("admin.title")}
      backTo="/admin"
      intro={isSetUp ? undefined : t("admin.intro")}
      footer={(
        <ActionFooter>
          {isSetUp && (
            <Button variant="danger-soft" className="flex-1" isDisabled={isPending} onPress={() => setIsRemoving(true)}>
              <Trash2 />
              {t("admin.removeKey")}
            </Button>
          )}
          <Button variant="primary" className="flex-1" isDisabled={!isDirty || !settings.isComplete} isPending={isPending} onPress={() => void settings.save()}>
            {t(isSetUp ? "admin.save" : "admin.turnOn")}
          </Button>
        </ActionFooter>
      )}
    >
      {isSetUp && (
        <Card>
          <Card.Content>
            <SwitchRow label={t("admin.title")} isSelected={draft.enabled} onChange={(enabled) => update({ enabled })} />
          </Card.Content>
        </Card>
      )}
      <ConnectionFields draft={draft} saved={saved.setup} models={models} errors={settings.errors} onProvider={settings.changeProvider} onChange={update} />
      {isSetUp && (
        <>
          <AiAccessFields access={draft.access} people={draft.people} monthlyLimit={draft.monthlyLimit} onChange={update} />
          <AiUsage usage={saved.usage} />
        </>
      )}
      <RemoveKeyDialog isOpen={isRemoving} onClose={() => setIsRemoving(false)} onRemoved={onSaved} />
      <LeaveDialog guard={guard} />
    </SubPage>
  );
};
