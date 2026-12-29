import type { ImportInfo } from "@risu/shared/import";
import type { FC } from "react";
import { defaultMaxImportMb, importFormats } from "@risu/shared/import";
import { useTranslation } from "react-i18next";
import { isApiRequestError } from "@/api/client";
import { Notice } from "@/components/states/notice/notice";
import { apiErrorMessage } from "@/utils/apiErrorMessage";
import { formatList } from "./importTexts";

interface ImportRefusedProps {
  error: unknown;
  info: ImportInfo | undefined;
}

export const ImportRefused: FC<ImportRefusedProps> = ({ error, info }) => {
  const { t } = useTranslation("settings");
  const max = info?.maxSizeMb ?? defaultMaxImportMb;
  const code = isApiRequestError(error) ? error.code : undefined;
  // The file was never looked at, so no heading about it
  if (code === "demo_read_only") {
    return <Notice status="danger">{apiErrorMessage(error, t("fileImport.otherError"))}</Notice>;
  }
  if (code === "import_too_large") {
    return <Notice status="danger" title={t("fileImport.tooLargeTitle")}>{t("fileImport.tooLargeText", { max })}</Notice>;
  }
  // A 413 without our error body came from a proxy in front of the server: its limit is lower than the server's, which would mislead here
  if (isApiRequestError(error) && error.status === 413) {
    return <Notice status="danger" title={t("fileImport.proxyRefusedTitle")}>{t("fileImport.proxyRefusedText", { max })}</Notice>;
  }
  if (code === "unsupported_import") {
    return (
      <>
        <Notice status="danger" title={t("fileImport.refusedTitle")}>{t("fileImport.refusedText", { formats: formatList(t, info?.formats ?? [...importFormats]), max })}</Notice>
        <p className="hint px-1">{t("fileImport.websiteHint")}</p>
      </>
    );
  }
  if (code === "import_unreadable") {
    return <Notice status="danger" title={t("fileImport.refusedTitle")}>{t("fileImport.refusedUnreadable", { max })}</Notice>;
  }
  return <Notice status="danger" title={t("fileImport.otherError")}>{apiErrorMessage(error, t("fileImport.otherError"))}</Notice>;
};
