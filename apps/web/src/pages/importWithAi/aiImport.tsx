import type { AiAvailability } from "@risu/shared/ai";
import type { FC } from "react";
import type { OpenRecipe } from "./useImportedRecipe";
import { Button, buttonVariants } from "@heroui/react";
import { TriangleAlert } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { ActionFooter } from "@/components/layouts/actionFooter/actionFooter";
import { WorkingState } from "@/components/loading/workingState";
import { PageHeader } from "@/components/navigation/pageHeader/pageHeader";
import { PageState } from "@/components/states/pageState/pageState";
import { useViewArrival } from "@/hooks/useViewArrival";
import { AiForm } from "./aiForm/aiForm";
import { usePickedFiles } from "./aiForm/usePickedFiles";
import { useAiImport } from "./useAiImport";

interface AiImportProps {
  ai: Extract<AiAvailability, { available: true }>;
  onRecipe: OpenRecipe;
  /** After every answer, as it counts towards the limit */
  onAnswer: () => void;
}

export const AiImport: FC<AiImportProps> = ({ ai, onRecipe, onAnswer }) => {
  const { t } = useTranslation("ai");
  const picked = usePickedFiles();
  const { step, problem, text, setText, start, cancel, backToForm } = useAiImport({ files: picked.files, onRecipe, onAnswer });
  useViewArrival(step);

  if (step === "reading") {
    return (
      <>
        <WorkingState title={t("reading.title")} />
        <ActionFooter>
          <Button variant="secondary" fullWidth onPress={cancel}>{t("reading.cancel")}</Button>
        </ActionFooter>
      </>
    );
  }
  if (step === "failed") {
    return (
      <>
        <PageHeader onBack={backToForm} />
        <PageState icon={TriangleAlert} title={t("failed.title")}>{problem}</PageState>
        <ActionFooter>
          <Link to="/add-recipe" className={buttonVariants({ variant: "secondary", className: "flex-1" })}>{t("failed.manually")}</Link>
          <Button variant="primary" className="flex-1" onPress={backToForm}>{t("failed.again")}</Button>
        </ActionFooter>
      </>
    );
  }
  return <AiForm ai={ai} picked={picked} text={text} onText={setText} onSubmit={() => void start()} />;
};
