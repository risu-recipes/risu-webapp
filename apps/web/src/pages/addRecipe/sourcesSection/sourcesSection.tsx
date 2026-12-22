import type { RecipeSource } from "../../../models/recipe";
import type { RecipePatch } from "../recipeEditor/useRecipeEditor";
import { Button, Card, Input, Label, TextField } from "@heroui/react";
import { Plus, X } from "lucide-react";
import { memo } from "react";
import { useTranslation } from "react-i18next";
import { removeAt, replaceAt } from "../../../utils/listOps";

interface SourcesSectionProps {
  sources: RecipeSource[];
  onChange: (patch: RecipePatch) => void;
}

export const SourcesSection = memo(({ sources, onChange }: SourcesSectionProps) => {
  const { t } = useTranslation("editor");
  const setSources = (next: RecipeSource[]) => onChange({ sources: next });
  const updateSource = (index: number, patch: Partial<RecipeSource>) =>
    setSources(replaceAt(sources, index, { ...sources[index], ...patch }));

  return (
    <Card>
      <Card.Header>
        <Card.Title>{t("sources.title")}</Card.Title>
      </Card.Header>
      <Card.Content className="flex flex-col gap-3">
        {sources.map((source, index) => (
          <div key={index} className="flex items-end gap-2">
            <TextField
              className="min-w-0 flex-1"
              value={source.name}
              onChange={(name) => updateSource(index, { name })}
            >
              <Label>{t("sources.name")}</Label>
              <Input placeholder={t("sources.namePlaceholder")} />
            </TextField>
            <TextField
              className="min-w-0 flex-1"
              value={source.url}
              onChange={(url) => updateSource(index, { url })}
            >
              <Label>{t("sources.url")}</Label>
              <Input placeholder="https://" />
            </TextField>
            <Button
              isIconOnly
              variant="ghost"
              aria-label={t("sources.remove")}
              onPress={() => setSources(removeAt(sources, index))}
            >
              <X />
            </Button>
          </div>
        ))}
        <Button
          variant="outline"
          onPress={() => setSources([...sources, { name: "", url: "" }])}
        >
          <Plus />
          {t("sources.add")}
        </Button>
      </Card.Content>
    </Card>
  );
});
