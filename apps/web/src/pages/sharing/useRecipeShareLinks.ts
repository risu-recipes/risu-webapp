import type { CreatedShareLink } from "@risu/shared/share";
import { maxShareLinksPerRecipe } from "@risu/shared/share";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { isApiRequestError } from "../../api/client";
import { createShareLink, listRecipeShareLinks, revokeShareLink } from "../../api/shareLinks";
import { useAsync } from "../../hooks/useAsync";
import { useToastAction } from "../../hooks/useToastAction";
import { apiErrorMessage } from "../../utils/apiErrorMessage";
import { shareLinkBody } from "../../utils/share/shareLinkInfo";

/** The share links of one recipe: the list (each link can be copied again), the link just made, revoking. */
export function useRecipeShareLinks(recipeId: string) {
  const { t } = useTranslation("sharing");
  const [version, setVersion] = useState(0);
  const [created, setCreated] = useState<CreatedShareLink | null>(null);
  const { isPending, run } = useToastAction((error, fallback) =>
    isApiRequestError(error) && error.code === "share_link_limit" ? t("sheet.limitReached", { count: maxShareLinksPerRecipe }) : apiErrorMessage(error, fallback)
  );
  const load = useCallback(() => listRecipeShareLinks(recipeId), [recipeId]);
  const { data, error, retry } = useAsync(load, version);
  const reload = () => setVersion((count) => count + 1);

  return {
    links: data,
    error,
    retry,
    isPending,
    created,
    dismissCreated: () => setCreated(null),
    create: async (days: number) => {
      let link: CreatedShareLink | null = null;
      const done = await run(async () => {
        link = await createShareLink(recipeId, shareLinkBody(days));
      }, { failure: t("sheet.createFailed") });
      if (link) setCreated(link);
      if (done) reload();
    },
    revoke: async (linkId: string) => {
      if (await run(() => revokeShareLink(recipeId, linkId), { success: t("link.revoked"), failure: t("link.revokeFailed") })) reload();
    },
  };
}
