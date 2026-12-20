import type { ImportedRecipeResult } from "@risu/shared/recipe";
import type { FC } from "react";
import { Button, Card, Form, Input, TextField } from "@heroui/react";
import { Link2 } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { isApiRequestError } from "../../../api/client";
import { importRecipeFromUrl } from "../../../api/recipes";
import { apiErrorMessage } from "../../../utils/apiErrorMessage";

interface UrlImportProps {
  /** Puts the imported recipe into the editor, as "Preview recipe" does; false when it could not be used. */
  onImported: (result: ImportedRecipeResult) => Promise<boolean>;
}

/** The host of a link for the status line; what was typed when it is not a link we can read. */
function hostOf(text: string): string {
  try {
    return new URL(text).hostname.replace(/^www\./, "");
  } catch {
    return text;
  }
}

/** Read a recipe from the link of a web page: nothing is saved, the form opens filled in. */
export const UrlImport: FC<UrlImportProps> = ({ onImported }) => {
  const { t } = useTranslation("editor");
  const [url, setUrl] = useState("");
  const [isImporting, setIsImporting] = useState(false);
  const [error, setError] = useState("");

  const change = (value: string) => {
    setUrl(value);
    setError("");
  };

  const submit = async () => {
    const link = url.trim();
    if (!link || isImporting) return;
    setIsImporting(true);
    setError("");
    try {
      const result = await importRecipeFromUrl(link);
      if (!(await onImported(result))) setError(t("importUrl.errors.noRecipe"));
    } catch (failure) {
      // Only a failed request has a text of its own; anything else is a page we could not get
      setError(isApiRequestError(failure) ? apiErrorMessage(failure, t("importUrl.errors.unreachable")) : t("importUrl.errors.unreachable"));
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <Card>
      <Card.Content className="flex flex-col gap-3">
        <span className="field-label">{t("importUrl.title")}</span>
        <p className="hint">{t("importUrl.hint")}</p>
        <Form
          className="flex items-start gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <TextField className="min-w-0 flex-1" value={url} onChange={change} isReadOnly={isImporting} isInvalid={!!error} aria-label={t("importUrl.label")}>
            <Input type="url" inputMode="url" autoComplete="off" placeholder="https://" />
          </TextField>
          <Button type="submit" variant="secondary" isPending={isImporting} isDisabled={!url.trim()}>
            {!isImporting && <Link2 />}
            {isImporting ? t("importUrl.importing") : t("importUrl.submit")}
          </Button>
        </Form>
        {isImporting && <p className="hint" role="status">{t("importUrl.reading", { host: hostOf(url.trim()) })}</p>}
        {error && <p role="alert" className="text-danger text-sm">{error}</p>}
      </Card.Content>
    </Card>
  );
};
