import type { FC } from "react";
import type { AiDraft } from "./aiDraft";
import { Button, Card } from "@heroui/react";
import { aiAccessModes, aiMonthlyLimit } from "@risu/shared/ai";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { NumberRow } from "@/components/fields/numberRow/numberRow";
import { SegmentedControl } from "@/components/fields/segmentedControl/segmentedControl";
import { andList } from "@/utils/lists";
import { PeopleSheet } from "./peopleSheet";

interface AiAccessFieldsProps extends Pick<AiDraft, "access" | "people" | "monthlyLimit"> {
  onChange: (change: Partial<AiDraft>) => void;
}

export const AiAccessFields: FC<AiAccessFieldsProps> = ({ access, people, monthlyLimit, onChange }) => {
  const { t } = useTranslation("ai");
  const [isChoosing, setIsChoosing] = useState(false);
  return (
    <>
      <div className="flex flex-col gap-2">
        <p className="field-label">{t("admin.access")}</p>
        <SegmentedControl
          label={t("admin.access")}
          options={aiAccessModes.map((id) => ({ id, label: t(`admin.accessModes.${id}`) }))}
          value={access}
          onChange={(next) => onChange({ access: next })}
        />
        {access === "selected" && (
          <>
            <p className="hint">{people.length > 0 ? andList(people.map(({ name }) => name)) : t("admin.nobody")}</p>
            <Button variant="secondary" fullWidth onPress={() => setIsChoosing(true)}>{t("admin.choosePeople")}</Button>
          </>
        )}
      </div>
      <Card className="list-card">
        <NumberRow label={t("admin.monthlyLimit")} hint={t("admin.monthlyLimitHint")} value={monthlyLimit} max={aiMonthlyLimit.max} onChange={(next) => onChange({ monthlyLimit: next })} />
      </Card>
      <PeopleSheet isOpen={isChoosing} onClose={() => setIsChoosing(false)} people={people} onChange={(next) => onChange({ people: next })} />
    </>
  );
};
