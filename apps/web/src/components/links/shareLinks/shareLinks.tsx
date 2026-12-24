import type { FC } from "react";
import { Button, Card } from "@heroui/react";
import { Link2 } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { OptionSelect } from "@/components/fields/optionSelect/optionSelect";
import { Section } from "@/components/layouts/section/section";
import { RowsLoading } from "@/components/loading/rowsLoading";
import { SectionError } from "@/components/states/sectionError/sectionError";
import { CreatedLinkCard } from "../createdLinkCard/createdLinkCard";
import { DEFAULT_SHARE_DAYS, shareExpiryDays } from "./shareLinkInfo";
import { ShareLinkRow } from "./shareLinkRow";
import { useRecipeShareLinks } from "./useRecipeShareLinks";

/** The body of the share dialog: make a link, copy it once, revoke the ones that exist. */
export const ShareLinks: FC<{ recipeId: string }> = ({ recipeId }) => {
  const { t } = useTranslation("sharing");
  const { links, error, retry, isPending, created, dismissCreated, create, revoke } = useRecipeShareLinks(recipeId);
  const [days, setDays] = useState<number>(DEFAULT_SHARE_DAYS);
  const lifetimeText = (count: number) => (count === 0 ? t("sheet.neverExpires") : t("sheet.lifetime", { count }));

  return (
    <div className="flex flex-col gap-4">
      <p className="hint">{t("sheet.text")}</p>
      <OptionSelect
        label={t("sheet.expires")}
        options={shareExpiryDays.map((count) => ({ id: String(count), label: lifetimeText(count) }))}
        value={String(days)}
        onChange={(id) => setDays(Number(id))}
      />
      <Button variant="primary" fullWidth isPending={isPending} onPress={() => void create(days)}>
        <Link2 />
        {t("sheet.create")}
      </Button>

      {created && <CreatedLinkCard title={t("sheet.createdTitle")} link={created.url} hint={t("sheet.createdHint")} isShownOnce={false} onClose={dismissCreated} />}

      <Section label={t("sheet.existing")} level={3} isFlush>
        {error ? (
          <SectionError message={t("sheet.loadFailed")} onRetry={retry} variant="plain" />
        ) : !links ? (
          <RowsLoading hasTitle={false} lines={2} trailing="button" />
        ) : links.length === 0 ? (
          <p className="hint">{t("sheet.none")}</p>
        ) : (
          <Card className="list-card">
            <ul aria-label={t("sheet.existing")}>
              {links.map((link) => (
                <ShareLinkRow key={link.id} link={link} isDisabled={isPending} onRevoke={() => revoke(link.id)} />
              ))}
            </ul>
          </Card>
        )}
      </Section>
    </div>
  );
};
