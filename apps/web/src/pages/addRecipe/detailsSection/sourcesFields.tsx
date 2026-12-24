import type { FC } from "react";
import type { RecipeSource } from "@/models/recipe";
import { Button, Input, Label, TextField } from "@heroui/react";
import { Plus, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { removeAt, replaceAt } from "@/utils/listOps";

interface SourcesFieldsProps {
  sources: RecipeSource[];
  onChange: (sources: RecipeSource[]) => void;
}

/** Where the recipe comes from: names and links, any number of them. */
export const SourcesFields: FC<SourcesFieldsProps> = ({ sources, onChange }) => {
  const { t } = useTranslation("editor");
  const updateSource = (index: number, patch: Partial<RecipeSource>) =>
    onChange(replaceAt(sources, index, { ...sources[index]!, ...patch }));

  return (
    <div role="group" aria-label={t("sources.title")} className="flex flex-col gap-3">
      <span className="field-label">{t("sources.title")}</span>
      {sources.map((source, index) => (
        // Sources have no id; the fields are controlled, so a removed row leaves nothing behind
        // eslint-disable-next-line react/no-array-index-key
        <div key={index} className="flex items-end gap-2">
          <TextField className="min-w-0 flex-1" value={source.name} onChange={(name) => updateSource(index, { name })}>
            <Label>{t("sources.name")}</Label>
            <Input placeholder={t("sources.namePlaceholder")} />
          </TextField>
          <TextField className="min-w-0 flex-1" value={source.url} onChange={(url) => updateSource(index, { url })}>
            <Label>{t("sources.url")}</Label>
            <Input placeholder="https://" />
          </TextField>
          <Button isIconOnly variant="ghost" aria-label={t("sources.remove")} onPress={() => onChange(removeAt(sources, index))}>
            <X />
          </Button>
        </div>
      ))}
      <Button variant="ghost" size="sm" className="add-row" onPress={() => onChange([...sources, { name: "", url: "" }])}>
        <Plus />
        {t("sources.add")}
      </Button>
    </div>
  );
};
