import type { AccessArea } from "@risu/shared/mcpAccess";
import type { FC } from "react";
import { Disclosure } from "@heroui/react";
import { Info } from "lucide-react";
import { useTranslation } from "react-i18next";

/** "What each level allows", folded in: for every area a sentence on Read and one on Edit. */
export const AccessLevelsInfo: FC<{ areas: readonly AccessArea[] }> = ({ areas }) => {
  const { t } = useTranslation("integrations");
  return (
    <Disclosure>
      <Disclosure.Heading>
        <Disclosure.Trigger className="access-info__trigger">
          <Info className="size-4 shrink-0" aria-hidden />
          {t("access.levels")}
          <Disclosure.Indicator className="ms-0" />
        </Disclosure.Trigger>
      </Disclosure.Heading>
      <Disclosure.Content>
        <Disclosure.Body className="flex flex-col gap-3 px-1 pt-1 pb-2">
          {areas.map((area) => (
            <div key={area} className="flex flex-col gap-0.5">
              <p className="field-label">{t(`access.area.${area}`)}</p>
              {(["read", "write"] as const).map((level) => (
                <p key={level} className="hint">
                  {`${t(`access.level.${level}`)}: ${t(`access.text.${area}.${level}`)}`}
                </p>
              ))}
            </div>
          ))}
        </Disclosure.Body>
      </Disclosure.Content>
    </Disclosure>
  );
};
