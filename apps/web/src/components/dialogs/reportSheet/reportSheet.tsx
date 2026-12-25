import type { CommunityServer } from "@risu/shared/community";
import type { ReportReason, ReportTargetType } from "@risu/shared/report";
import type { FC } from "react";
import { Button, Label, Radio, RadioGroup, TextArea, TextField } from "@heroui/react";
import { maxReportNoteLength, reportReasons } from "@risu/shared/report";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ResponsiveDialog } from "../responsiveDialog/responsiveDialog";
import { useReport } from "./useReport";

const TEXTS = {
  recipe: { title: "report.title", notePlaceholder: "report.notePlaceholder" },
  collection: { title: "report.collectionTitle", notePlaceholder: "report.collectionNotePlaceholder" },
  user: { title: "report.profileTitle", notePlaceholder: "report.profileNotePlaceholder" },
} as const satisfies Record<ReportTargetType, object>;

interface ReportSheetProps {
  targetId: string;
  /** What is reported; a recipe unless said otherwise */
  targetType?: ReportTargetType;
  /** The title of the recipe or collection, or the name of the person */
  title: string;
  ownerName: string;
  /** The server a recipe is on, whose admins get the report; this one when not given */
  server?: CommunityServer;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Reason and an optional note about someone else's public recipe or collection, or about their profile; the person never learns who reported. */
export const ReportSheet: FC<ReportSheetProps> = ({ targetId, targetType = "recipe", title, ownerName, server, isOpen, onOpenChange }) => {
  const { t } = useTranslation(["recipe", "common", "communities"]);
  const { isPending, send } = useReport(targetId, targetType, server?.key);
  const [reason, setReason] = useState<ReportReason>("spam");
  const [note, setNote] = useState("");

  const handleSend = async () => {
    if (await send(reason, note)) {
      setNote("");
      setReason("spam");
      onOpenChange(false);
    }
  };

  return (
    <ResponsiveDialog isOpen={isOpen} onOpenChange={onOpenChange} title={t(TEXTS[targetType].title)}>
      <ResponsiveDialog.Body className="flex flex-col gap-4">
        <p className="hint">{targetType === "user" ? title : t("report.subtitle", { title, name: ownerName })}</p>
        <RadioGroup aria-label={t("report.reason")} value={reason} onChange={(value) => setReason(value as ReportReason)}>
          {reportReasons.map((id) => (
            <Radio key={id} value={id}>
              <Radio.Content>
                <Radio.Control>
                  <Radio.Indicator />
                </Radio.Control>
                <Label>{t(`report.reasons.${id}`)}</Label>
              </Radio.Content>
            </Radio>
          ))}
        </RadioGroup>
        <TextField fullWidth value={note} onChange={setNote}>
          <Label>{t("report.note")}</Label>
          <TextArea rows={3} maxLength={maxReportNoteLength} placeholder={t(TEXTS[targetType].notePlaceholder)} />
        </TextField>
        <p className="hint text-xs">{server ? t("communities:recipe.reportPrivacy", { server: server.name }) : t("report.privacy", { name: ownerName })}</p>
      </ResponsiveDialog.Body>
      <ResponsiveDialog.Footer>
        <ResponsiveDialog.Cancel onPress={() => onOpenChange(false)} />
        <Button variant="primary" isPending={isPending} onPress={() => void handleSend()}>
          {t("report.send")}
        </Button>
      </ResponsiveDialog.Footer>
    </ResponsiveDialog>
  );
};
