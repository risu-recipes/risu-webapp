import type { AiProvider } from "@risu/shared/ai";
import { aiProviderNames } from "@risu/shared/ai";
import { i18n } from "@/i18n/i18n";

/** Who gets the texts and photos, for "are sent to …" */
export const aiReceiver = (provider: AiProvider): string => (provider === "custom" ? i18n.t("ai:form.ownServer") : aiProviderNames[provider]);
