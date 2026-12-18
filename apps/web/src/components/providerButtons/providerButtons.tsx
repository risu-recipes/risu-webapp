import type { FC } from "react";
import { Button } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { useInstance } from "../../hooks/useInstance";

interface ProviderButtonsProps {
  isDisabled: boolean;
  onSelect: (provider: { id: string; name: string }) => void;
}

/** One "Continue with ..." button per login provider the instance offers */
export const ProviderButtons: FC<ProviderButtonsProps> = ({ isDisabled, onSelect }) => {
  const { t } = useTranslation("auth");
  const { instance } = useInstance();
  return (
    <div className="flex flex-col gap-2.5">
      {instance?.oidcProviders.map((provider) => (
        <Button key={provider.id} variant="outline" fullWidth isDisabled={isDisabled} onPress={() => onSelect(provider)}>
          {t("continueWith", { name: provider.name })}
        </Button>
      ))}
    </div>
  );
};
