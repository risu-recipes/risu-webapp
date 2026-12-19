import type { FC } from "react";
import { Button, Card, Label, ListBox, Select } from "@heroui/react";
import { Link2 } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { CopyField } from "../../components/copyField/copyField";
import { RowsLoading } from "../../components/loading/rowsLoading";
import { DEFAULT_SHARE_DAYS, shareExpiryDays } from "../../utils/share/shareLinkInfo";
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
      <Select fullWidth value={String(days)} onChange={(key) => key && setDays(Number(key))}>
        <Label>{t("sheet.expires")}</Label>
        <Select.Trigger>
          <Select.Value />
          <Select.Indicator />
        </Select.Trigger>
        <Select.Popover>
          <ListBox>
            {shareExpiryDays.map((count) => (
              <ListBox.Item key={count} id={String(count)} textValue={lifetimeText(count)}>
                {lifetimeText(count)}
                <ListBox.ItemIndicator />
              </ListBox.Item>
            ))}
          </ListBox>
        </Select.Popover>
      </Select>
      <Button variant="primary" fullWidth isPending={isPending} onPress={() => void create(days)}>
        <Link2 />
        {t("sheet.create")}
      </Button>

      {created && (
        <Card className="gap-3" role="region" aria-label={t("sheet.createdTitle")}>
          <h3 className="section-title">{t("sheet.createdTitle")}</h3>
          <p className="hint">{t("sheet.createdText")}</p>
          <CopyField value={created.url} label={t("sheet.createdTitle")} copyLabel={t("sheet.copy")} messages={{ success: t("sheet.copied"), failure: t("sheet.copyFailed") }} />
          <Button variant="ghost" onPress={dismissCreated}>
            {t("sheet.close")}
          </Button>
        </Card>
      )}

      <section className="flex flex-col gap-2">
        <p className="section-label">{t("sheet.existing")}</p>
        {error ? (
          <div className="flex flex-col items-start gap-2">
            <p className="hint">{t("sheet.loadFailed")}</p>
            <Button variant="secondary" onPress={retry}>{t("sheet.retry")}</Button>
          </div>
        ) : !links ? (
          <RowsLoading hasTitle={false} lines={2} trailing="button" />
        ) : links.length === 0 ? (
          <p className="hint">{t("sheet.none")}</p>
        ) : (
          <Card className="list-card">
            <ul aria-label={t("sheet.existing")}>
              {links.map((link) => (
                <ShareLinkRow key={link.id} link={link} isDisabled={isPending} onRevoke={() => void revoke(link.id)} />
              ))}
            </ul>
          </Card>
        )}
      </section>
    </div>
  );
};
