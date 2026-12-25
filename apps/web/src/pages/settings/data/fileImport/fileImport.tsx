import type { FC } from "react";
import { Button, Card } from "@heroui/react";
import { defaultMaxImportMb, importFormats } from "@risu/shared/import";
import { Upload } from "lucide-react";
import { useCallback } from "react";
import { FileTrigger } from "react-aria-components";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { getImportInfo } from "@/api/imports";
import { ActionFooter } from "@/components/layouts/actionFooter/actionFooter";
import { SubPage } from "@/components/layouts/subPage/subPage";
import { InlineLoading } from "@/components/loading/inlineLoading";
import { Notice } from "@/components/states/notice/notice";
import { useAsync } from "@/hooks/useAsync";
import { useToastAction } from "@/hooks/useToastAction";
import { formatBytes } from "@/utils/formatBytes";
import { FileCard } from "./fileCard";
import { ImportChoices } from "./importChoices";
import { ImportProgress } from "./importProgress";
import { ImportRefused } from "./importRefused";
import { ImportSummary } from "./importSummary";
import { formatList, sourceLine } from "./importTexts";
import { recipesToImport, useFileImport } from "./useFileImport";

/** Opens the file picker; the server finds out the format, so any file may be chosen */
const ChooseButton: FC<{ label: string; onSelect: (file: File) => void; variant?: "primary" | "outline" }> = ({ label, onSelect, variant = "primary" }) => (
  <FileTrigger onSelect={(files) => {
    const file = files?.[0];
    if (file) onSelect(file);
  }}
  >
    <Button variant={variant} fullWidth>
      <Upload />
      {label}
    </Button>
  </FileTrigger>
);

/**
 * `/settings/data/import`: bring recipes in from a file. Choose a file, see what is in it and choose what to take,
 * watch it import, then read what came in and what was left out. A file of no known format says which ones are.
 */
export const FileImport: FC = () => {
  const { t } = useTranslation("settings");
  const navigate = useNavigate();
  const { data: info } = useAsync(useCallback(() => getImportInfo(), []));
  const { step, choices, setChoices, choose, start, reset } = useFileImport(info?.maxSizeMb);
  const starting = useToastAction();
  const max = info?.maxSizeMb ?? defaultMaxImportMb;

  const footer = (() => {
    switch (step.kind) {
      case "preview": {
        const count = recipesToImport(step.preview, choices);
        return (
          <ActionFooter>
            <Button variant="primary" fullWidth isPending={starting.isPending} onPress={() => void starting.run(start, { failure: t("fileImport.startFailed") })}>
              {t("fileImport.start", { count })}
            </Button>
          </ActionFooter>
        );
      }
      case "refused":
        return (
          <ActionFooter>
            <ChooseButton label={t("fileImport.chooseAnother")} onSelect={(file) => void choose(file)} />
          </ActionFooter>
        );
      case "done":
        return (
          <ActionFooter>
            <Button variant="outline" className="flex-1" onPress={reset}>{t("fileImport.importAnother")}</Button>
            <Button variant="primary" className="flex-1" onPress={() => void navigate("/")}>{t("fileImport.myRecipes")}</Button>
          </ActionFooter>
        );
      default:
        return undefined;
    }
  })();

  return (
    <SubPage title={t("fileImport.title")} backTo="/settings/data" intro={step.kind === "choose" ? t("fileImport.intro") : undefined} footer={footer} pageFooter={false}>
      {step.kind === "choose" && (
        <>
          <Card className="gap-3">
            <h2 className="section-title">{t("fileImport.chooseTitle")}</h2>
            <p className="hint">{t("fileImport.chooseText", { max, formats: formatList(t, info?.formats ?? [...importFormats]) })}</p>
            <ChooseButton label={t("fileImport.choose")} onSelect={(file) => void choose(file)} />
          </Card>
          <p className="hint px-1">{t("fileImport.websiteHint")}</p>
        </>
      )}
      {step.kind === "reading" && (
        <Card className="flex-row items-center gap-3" aria-live="polite">
          <InlineLoading />
          <div className="flex min-w-0 flex-1 flex-col">
            <span className="font-semibold break-words">{step.file.name}</span>
            <span className="hint">{t("fileImport.reading")}</span>
          </div>
        </Card>
      )}
      {step.kind === "refused" && (
        <>
          <FileCard name={step.file.name} detail={formatBytes(step.file.size)} onChange={(file) => void choose(file)} />
          <ImportRefused error={step.error} info={info} />
        </>
      )}
      {step.kind === "preview" && (
        <>
          <FileCard name={step.file.name} detail={sourceLine(t, step.preview)} onChange={(file) => void choose(file)} />
          <ImportChoices preview={step.preview} choices={choices} onChange={setChoices} isDisabled={starting.isPending} />
        </>
      )}
      {step.kind === "running" && (
        <>
          <FileCard name={step.file.name} detail={sourceLine(t, step.preview)} />
          <ImportProgress progress={step.job.progress} />
        </>
      )}
      {step.kind === "done" && step.job.state === "done" && step.job.summary && <ImportSummary summary={step.job.summary} fileName={step.file.name} />}
      {step.kind === "done" && step.job.state === "failed" && (
        <>
          <FileCard name={step.file.name} detail={sourceLine(t, step.preview)} />
          <Notice status="danger" title={t("fileImport.failedTitle")}>{t("fileImport.failedText")}</Notice>
        </>
      )}
    </SubPage>
  );
};
