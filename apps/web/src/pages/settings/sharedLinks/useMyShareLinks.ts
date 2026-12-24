import { useTranslation } from "react-i18next";
import { listMyShareLinks, revokeShareLink } from "@/api/shareLinks";
import { useAsync } from "@/hooks/useAsync";
import { useToastAction } from "@/hooks/useToastAction";

/** All share links of the user, with revoking. */
export function useMyShareLinks() {
  const { t } = useTranslation("sharing");
  const { isPending, run } = useToastAction();
  const { data, error, retry, reload } = useAsync(listMyShareLinks);

  return {
    links: data,
    error,
    retry,
    isPending,
    revoke: async (recipeId: string, linkId: string) => {
      if (await run(() => revokeShareLink(recipeId, linkId), { success: t("link.revoked"), failure: t("link.revokeFailed") })) {
        reload();
      }
    },
  };
}
