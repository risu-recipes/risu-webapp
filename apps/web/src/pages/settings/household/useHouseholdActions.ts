import { useTranslation } from "react-i18next";
import * as api from "../../../api/household";
import { useToastAction } from "../../../hooks/useToastAction";
import { householdErrorMessage } from "../../../utils/household/householdErrorMessage";

/**
 * Every change of the household as one call that tells the outcome in a toast and answers whether it worked.
 * `onChanged` runs after each success so the page loads the new state.
 */
export function useHouseholdActions(onChanged: () => void) {
  const { t } = useTranslation("household");
  const { isPending, run } = useToastAction(householdErrorMessage);

  const change = async (action: () => Promise<unknown>, messages: { success?: string; failure: string }) => {
    const done = await run(action, messages);
    if (done) onChanged();
    return done;
  };

  return {
    isPending,
    create: (name: string, timezone: string) => change(() => api.createHousehold({ name, timezone }), { success: t("none.created"), failure: t("none.createFailed") }),
    rename: (name: string) => change(() => api.updateHousehold({ name }), { success: t("rename.saved"), failure: t("rename.failed") }),
    setTimeZone: (timezone: string) => change(() => api.updateHousehold({ timezone }), { success: t("timeZone.saved"), failure: t("timeZone.failed") }),
    leave: () => change(() => api.leaveHousehold(), { success: t("leave.left"), failure: t("leave.failed") }),
    removeMember: (userId: string, name: string) => change(() => api.removeMember(userId), { success: t("member.removed", { name }), failure: t("member.removeFailed") }),
    handOver: (userId: string, name: string) => change(() => api.handOverManager(userId), { success: t("member.handedOver", { name }), failure: t("member.handOverFailed") }),
    accept: (inviteId: string, householdName: string) => change(() => api.acceptInvite(inviteId), { success: t("join.joined", { name: householdName }), failure: t("join.failed") }),
    decline: (inviteId: string) => change(() => api.declineInvite(inviteId), { success: t("none.declined"), failure: t("none.declineFailed") }),
    acceptByToken: (token: string, householdName: string) => change(() => api.acceptInviteByToken(token), { success: t("join.joined", { name: householdName }), failure: t("join.failed") }),
  };
}
