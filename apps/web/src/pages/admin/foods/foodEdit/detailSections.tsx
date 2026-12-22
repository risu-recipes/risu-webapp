import type { FC, ReactNode } from "react";
import type { FoodForm } from "../utils/foodForm";
import { Accordion, Card, Description, Input, Label, TextField } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { formatNumber } from "../../../../utils/numberUtils";
import { usdaIdOf, weightsSummary } from "../utils/foodForm";
import { NutritionFields } from "./nutritionFields";
import { OptionalNumberField } from "./optionalNumberField";
import { WeightsFields } from "./weightsFields";

interface SectionProps {
  id: string;
  title: string;
  /** One line of what the section holds, shown while it is closed too */
  summary: string;
  children: ReactNode;
}

const Section: FC<SectionProps> = ({ id, title, summary, children }) => (
  <Accordion.Item id={id}>
    <Accordion.Heading>
      <Accordion.Trigger>
        <span className="flex min-w-0 flex-1 items-baseline justify-between gap-3">
          <span>{title}</span>{" "}
          <span className="hint truncate">{summary}</span>
        </span>
        <Accordion.Indicator />
      </Accordion.Trigger>
    </Accordion.Heading>
    <Accordion.Panel>
      <Accordion.Body className="flex flex-col gap-4">{children}</Accordion.Body>
    </Accordion.Panel>
  </Accordion.Item>
);

interface DetailSectionsProps {
  form: FoodForm;
  onChange: (patch: Partial<FoodForm>) => void;
  onFillFromUsda: () => void;
}

/** The parts of a food most people leave alone, closed with a line each: weights, nutrition, how long it keeps, sources */
export const DetailSections: FC<DetailSectionsProps> = ({ form, onChange, onFillFromUsda }) => {
  const { t } = useTranslation(["foods", "units"]);
  const weight = weightsSummary(form);
  const { kcal } = form.nutrition;
  const usdaId = usdaIdOf(form.source);

  return (
    <Card className="list-card">
      <Accordion allowsMultipleExpanded>
        <Section id="weights" title={t("edit.weights.title")} summary={weight ? t("edit.weights.summary", { unit: t(`units:${weight.unit}`, { count: 1 }), grams: formatNumber(weight.grams ?? 0) }) : t("edit.none")}>
          <WeightsFields weights={form.weights} density={form.density} onChange={onChange} />
        </Section>
        <Section id="nutrition" title={t("edit.nutrition.title")} summary={kcal === null ? t("edit.notSet") : t("edit.nutrition.summary", { kcal: formatNumber(Math.round(kcal)) })}>
          <NutritionFields nutrition={form.nutrition} onChange={(nutrition) => onChange({ nutrition })} onFillFromUsda={onFillFromUsda} />
        </Section>
        <Section id="keeps" title={t("edit.keeps.title")} summary={form.keepsDays === null ? t("edit.notSet") : t("edit.keeps.summary", { count: form.keepsDays })}>
          <OptionalNumberField label={t("edit.keeps.days")} hint={t("edit.keeps.hint")} value={form.keepsDays} onChange={(keepsDays) => onChange({ keepsDays: keepsDays === null ? null : Math.round(keepsDays) })} />
        </Section>
        <Section id="source" title={t("edit.source.title")} summary={usdaId ? t("edit.source.usda", { id: usdaId }) : form.source.trim() || t("edit.none")}>
          <TextField fullWidth maxLength={100} value={form.source} onChange={(source) => onChange({ source })}>
            <Label>{t("edit.source.source")}</Label>
            <Input />
            <Description>{t("edit.source.sourceHint")}</Description>
          </TextField>
          <TextField fullWidth maxLength={100} value={form.image} onChange={(image) => onChange({ image })}>
            <Label>{t("edit.source.image")}</Label>
            <Input />
            <Description>{t("edit.source.imageHint")}</Description>
          </TextField>
        </Section>
      </Accordion>
    </Card>
  );
};
