import { useTranslation } from "react-i18next";
import { removeAvatar, uploadAvatar } from "../../../api/me";
import { useAuth } from "../../../contexts/authContext";
import { useToastAction } from "../../../hooks/useToastAction";
import { accountErrorMessage } from "../../../utils/auth/accountErrorMessage";
import { compressAvatar } from "../../../utils/imageUtils/compressImage";
import { isRateLimited, retryWhen } from "../../../utils/retryWait/retryWait";

/** Changes or removes the avatar of the signed-in user; the page shows the new one once the user is read again. */
export function useAvatar() {
  const { t } = useTranslation("settings");
  const { refresh } = useAuth();
  const { isPending, run } = useToastAction((error, fallback) =>
    isRateLimited(error) ? t("profile.photoRateLimited", { when: retryWhen(error) }) : accountErrorMessage(error, fallback));

  const change = (action: () => Promise<unknown>, success: string) =>
    run(async () => {
      await action();
      await refresh();
    }, { success, failure: t("profile.photoFailed") });

  return {
    isPending,
    pick: (file: File) => change(async () => uploadAvatar(await compressAvatar(file)), t("profile.photoUpdated")),
    remove: () => change(removeAvatar, t("profile.photoRemoved")),
  };
}
