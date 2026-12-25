import type { FC } from "react";
import { Check } from "lucide-react";
import { useTranslation } from "react-i18next";
import { checkCommunityAddress } from "@/api/communities";
import { InlineLoading } from "@/components/loading/inlineLoading";
import { Notice } from "@/components/states/notice/notice";
import { useAsync } from "@/hooks/useAsync";
import { hostOf } from "./utils/hostOf";

/** Whether other servers can reach this one, checked when it shows. A failed check says nothing: joining checks it again. */
export const AddressCheck: FC = () => {
  const { t } = useTranslation("communities");
  const { data, isLoading } = useAsync(checkCommunityAddress);
  if (isLoading) {
    return (
      <p className="hint flex items-center gap-2">
        <InlineLoading />
        {t("address.checking")}
      </p>
    );
  }
  if (!data) return null;
  if (data.status === "ok") {
    return (
      <p role="status" className="text-success flex items-center gap-2 text-sm">
        <Check className="size-4 shrink-0" aria-hidden />
        <span className="min-w-0 break-words">{t("address.ok", { host: hostOf(data.origin) })}</span>
      </p>
    );
  }
  return <Notice status="warning">{data.status === "needs_https" ? t("address.needsHttps", { origin: data.origin }) : t("address.unreachable", { host: hostOf(data.origin) })}</Notice>;
};
