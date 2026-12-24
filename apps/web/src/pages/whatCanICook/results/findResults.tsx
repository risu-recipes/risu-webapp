import type { FC, ReactNode } from "react";
import { Button, Card } from "@heroui/react";
import { ChefHat } from "lucide-react";
import { useTranslation } from "react-i18next";
import { ResultRowsLoading } from "../../../components/loading/resultRowsLoading";
import { PageState } from "../../../components/pageState/pageState";
import { SectionError } from "../../../components/sectionError/sectionError";

interface FindResultsProps {
  /** What was picked, in one line */
  summary: ReactNode;
  onChange: () => void;
  /** How many recipes there are; undefined while the first ones load */
  count: number | undefined;
  /** False while a changed search loads and the last results stay */
  isCurrent: boolean;
  error: unknown;
  onRetry: () => void;
  /** When there are no matches; `offer` leads to everyone's recipes when those have some, and `closest` lists what comes near */
  empty: { title: string; text: string; announcement: string; offer?: { label: string; onPress: () => void }; closest?: ReactNode };
  children: ReactNode;
}

/** The results of a search: what it was for with "Change", and the list */
export const FindResults: FC<FindResultsProps> = ({ summary, onChange, count, isCurrent, error, onRetry, empty, children }) => {
  const { t } = useTranslation("find");
  const isKnown = error === undefined && count !== undefined && isCurrent;
  const announcement = !isKnown ? "" : count === 0 ? empty.announcement : t("results.found", { count });
  const offer = empty.offer && <Button variant="secondary" onPress={empty.offer.onPress}>{empty.offer.label}</Button>;
  const nothing = empty.closest ? (
    <>
      {offer && <Card className="gap-2"><p className="hint">{empty.text}</p>{offer}</Card>}
      {empty.closest}
    </>
  ) : (
    <PageState icon={ChefHat} title={empty.title} actions={offer}>{empty.text}</PageState>
  );
  return (
    <>
      <Button variant="outline" fullWidth className="find-summary" onPress={onChange}>
        {summary}
        <span className="find-summary__change">{t("results.change")}</span>
      </Button>
      {error !== undefined ? (
        <SectionError message={t("results.failed")} onRetry={onRetry} />
      ) : count === undefined ? (
        <ResultRowsLoading />
      ) : (
        <div aria-busy={!isCurrent} className={`flex flex-col gap-5 ${isCurrent ? "" : "find-results--loading"}`}>
          {count === 0 ? nothing : children}
        </div>
      )}
      <p role="status" className="sr-only">{announcement}</p>
    </>
  );
};
