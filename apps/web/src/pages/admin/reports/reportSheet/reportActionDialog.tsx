import type { FC } from "react";
import type { ReportAction } from "../../../../api/adminReports";
import { AlertDialog, Button, Label, TextArea, TextField } from "@heroui/react";
import { maxReportNoteLength } from "@risu/shared/report";
import { useState } from "react";
import { useTranslation } from "react-i18next";

interface ReportActionDialogProps {
  action: ReportAction;
  isPending: boolean;
  onConfirm: (note: string) => void;
  onClose: () => void;
}

/** Asks to confirm one report action, with an optional note kept with the resolution. */
export const ReportActionDialog: FC<ReportActionDialogProps> = ({ action, isPending, onConfirm, onClose }) => {
  const { t } = useTranslation(["admin", "common"]);
  const [note, setNote] = useState("");
  return (
    <AlertDialog.Backdrop isOpen onOpenChange={(open) => !open && onClose()}>
      <AlertDialog.Container>
        <AlertDialog.Dialog>
          <AlertDialog.Header>
            <AlertDialog.Icon status={action === "dismiss" || action === "resolve" ? "accent" : "danger"} />
            <AlertDialog.Heading>{t(`reports.confirm.${action}.title`)}</AlertDialog.Heading>
          </AlertDialog.Header>
          <AlertDialog.Body className="flex flex-col gap-3">
            <p>{t(`reports.confirm.${action}.text`)}</p>
            <TextField value={note} onChange={setNote} maxLength={maxReportNoteLength}>
              <Label>{t("reports.noteLabel")}</Label>
              <TextArea rows={3} />
            </TextField>
          </AlertDialog.Body>
          <AlertDialog.Footer>
            <Button variant="tertiary" onPress={onClose}>
              {t("common:actions.cancel")}
            </Button>
            <Button variant={action === "dismiss" || action === "resolve" ? "primary" : "danger"} isPending={isPending} onPress={() => onConfirm(note)}>
              {t(`reports.confirm.${action}.button`)}
            </Button>
          </AlertDialog.Footer>
        </AlertDialog.Dialog>
      </AlertDialog.Container>
    </AlertDialog.Backdrop>
  );
};
