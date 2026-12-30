import type { AdminSource } from "@risu/shared/source";
import type { FC, ReactNode } from "react";
import { Card, ListBox } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { Section } from "@/components/layouts/section/section";
import { SettingsRow } from "@/components/lists/settingsRow/settingsRow";
import { formatDateTime } from "@/utils/dates/formatDate";
import { languageNames } from "../utils/sourceSummary";

const Fact: FC<{ label: string; children: ReactNode }> = ({ label, children }) => (
  <div className="list-row justify-between px-4 py-3">
    <dt className="row-title">{label}</dt>
    <dd className="row-value">{children}</dd>
  </div>
);

export const SourceFacts: FC<{ source: AdminSource }> = ({ source }) => {
  const { t } = useTranslation("sources");
  const { address, recipeCount, languages, unmatchedCount, updatedAt, isUpdating } = source;
  return (
    <Section label={t("page.recipes")}>
      <Card className="list-card">
        <dl>
          {address && <Fact label={t("add.addressLabel")}>{address}</Fact>}
          <Fact label={t("page.recipes")}>{recipeCount}</Fact>
          {languages.length > 0 && <Fact label={t("page.language", { count: languages.length })}>{languageNames(languages)}</Fact>}
          <Fact label={t("page.updated")}>{isUpdating ? t("page.updating") : updatedAt ? formatDateTime(updatedAt) : t("page.never")}</Fact>
        </dl>
      </Card>
      {unmatchedCount > 0 && (
        <Card className="list-card">
          <ListBox aria-label={t("page.unmatched")}>
            <SettingsRow id="unmatched" title={t("page.unmatched")} end={<span className="row-value">{unmatchedCount}</span>} href="/admin/foods/unmatched" />
          </ListBox>
        </Card>
      )}
    </Section>
  );
};
