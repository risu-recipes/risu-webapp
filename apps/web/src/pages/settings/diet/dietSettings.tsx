import type { DietaryNeeds } from "@risu/shared/foods/dietaryNeeds";
import type { FC, ReactNode } from "react";
import { Button, useOverlayState } from "@heroui/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { getDietaryNeeds, saveDietaryNeeds } from "@/api/dietaryNeeds";
import { LeaveDialog } from "@/components/dialogs/discardDialog/leaveDialog";
import { DietChoice } from "@/components/fields/dietChoice/dietChoice";
import { SheetField } from "@/components/fields/sheetField/sheetField";
import { ActionFooter } from "@/components/layouts/actionFooter/actionFooter";
import { Section } from "@/components/layouts/section/section";
import { SubPage } from "@/components/layouts/subPage/subPage";
import { FormLoading } from "@/components/loading/formLoading";
import { Notice } from "@/components/states/notice/notice";
import { SectionError } from "@/components/states/sectionError/sectionError";
import { useAsync } from "@/hooks/useAsync";
import { useBack } from "@/hooks/useBack";
import { useFormGuard } from "@/hooks/useFormGuard";
import { useToastAction } from "@/hooks/useToastAction";
import { contentsLine } from "@/utils/foods/contentText";
import { ContentsSheet } from "./contentsSheet";

const Layout: FC<{ onSave?: () => void; isPending?: boolean; children: ReactNode }> = ({ onSave, isPending, children }) => {
  const { t } = useTranslation(["settings", "common"]);
  const back = useBack("/settings");
  const footer = (
    <ActionFooter>
      <Button variant="secondary" className="flex-1" onPress={back}>
        {t("common:actions.cancel")}
      </Button>
      <Button variant="primary" className="flex-1" isPending={isPending} isDisabled={!onSave} onPress={onSave}>
        {t("common:actions.save")}
      </Button>
    </ActionFooter>
  );
  return <SubPage title={t("diet.title")} backTo="/settings" footer={footer}>{children}</SubPage>;
};

const DietForm: FC<{ initial: DietaryNeeds }> = ({ initial }) => {
  const { t } = useTranslation("settings");
  const [needs, setNeeds] = useState(initial);
  const sheet = useOverlayState();
  const back = useBack("/settings");
  const { isPending, run } = useToastAction();
  const guard = useFormGuard(needs.diet !== initial.diet || needs.avoids.join() !== initial.avoids.join());
  const change = (patch: Partial<DietaryNeeds>) => setNeeds((current) => ({ ...current, ...patch }));

  const save = async () => {
    if (!(await run(() => saveDietaryNeeds(needs), { success: t("diet.saved"), failure: t("diet.saveFailed") }))) return;
    guard.allowLeaving();
    back();
  };

  return (
    <Layout onSave={() => void save()} isPending={isPending}>
      <Section label={t("diet.diet")}>
        <DietChoice label={t("diet.diet")} noneLabel={t("diet.noDiet")} value={needs.diet} onChange={(diet) => change({ diet })} />
      </Section>
      <SheetField
        label={t("diet.avoids")}
        value={contentsLine(needs.avoids) || undefined}
        placeholder={t("diet.nothing")}
        hint={t("diet.avoidsHint")}
        onPress={sheet.open}
      />
      <Notice>{t("diet.info")}</Notice>
      <ContentsSheet isOpen={sheet.isOpen} onOpenChange={sheet.setOpen} value={needs.avoids} onChange={(avoids) => change({ avoids })} />
      <LeaveDialog guard={guard} />
    </Layout>
  );
};

export const DietSettings: FC = () => {
  const { data, error, retry } = useAsync(getDietaryNeeds);
  if (data) return <DietForm initial={data} />;
  return <Layout>{error === undefined ? <FormLoading fields={3} /> : <SectionError onRetry={retry} />}</Layout>;
};
