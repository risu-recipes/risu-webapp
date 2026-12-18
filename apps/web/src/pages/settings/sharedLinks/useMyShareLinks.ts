import { useState } from "react";
import { useTranslation } from "react-i18next";
import { listMyShareLinks, revokeShareLink } from "../../../api/shareLinks";
import { useAsync } from "../../../hooks/useAsync";
import { useToastAction } from "../../../hooks/useToastAction";

/** All share links of the user, with revoking. */
export function useMyShareLinks() {
  const { t } = useTranslation("sharing");
  const [version, setVersion] = useState(0);
  const { isPending, run } = useToastAction();
  const { data, error, retry } = useAsync(listMyShareLinks, version);

  return {
    links: data,
    error,
    retry,
    isPending,
    revoke: async (recipeId: string, linkId: string) => {
      if (await run(() => revokeShareLink(recipeId, linkId), { success: t("link.revoked"), failure: t("link.revokeFailed") })) {
        setVersion((count) => count + 1);
      }
    },
  };
}
