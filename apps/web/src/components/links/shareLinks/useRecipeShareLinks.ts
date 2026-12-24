import type { CreatedShareLink } from "@risu/shared/share";
import { maxShareLinksPerRecipe } from "@risu/shared/share";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { isApiRequestError } from "@/api/client";
import { createShareLink, listRecipeShareLinks, revokeShareLink } from "@/api/shareLinks";
import { useAsync } from "@/hooks/useAsync";
import { useToastAction } from "@/hooks/useToastAction";
import { apiErrorMessage } from "@/utils/apiErrorMessage";
import { shareLinkBody } from "./shareLinkInfo";

/** The share links of one recipe: the list (each link can be copied again), the link just made, revoking. */
export function useRecipeShareLinks(recipeId: string) {
  const { t } = useTranslation("sharing");
  const [created, setCreated] = useState<CreatedShareLink | null>(null);
  const { isPending, run } = useToastAction((error, fallback) =>
    isApiRequestError(error) && error.code === "share_link_limit" ? t("sheet.limitReached", { count: maxShareLinksPerRecipe }) : apiErrorMessage(error, fallback)
  );
  const load = useCallback(() => listRecipeShareLinks(recipeId), [recipeId]);
  const { data, error, retry, reload } = useAsync(load);

  return {
    links: data,
    error,
    retry,
    isPending,
    created,
    dismissCreated: () => setCreated(null),
    create: async (days: number) => {
      if (await run(async () => setCreated(await createShareLink(recipeId, shareLinkBody(days))), { failure: t("sheet.createFailed") })) reload();
    },
    revoke: async (linkId: string) => {
      if (await run(() => revokeShareLink(recipeId, linkId), { success: t("link.revoked"), failure: t("link.revokeFailed") })) reload();
    },
  };
}
