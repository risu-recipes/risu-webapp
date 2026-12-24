import type { ImportedRecipeResult } from "@risu/shared/recipe";
import type { FC } from "react";
import { Button, Form, Input, TextField } from "@heroui/react";
import { Link2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { isApiRequestError } from "@/api/client";
import { importRecipeFromUrl } from "@/api/recipes";
import { apiErrorMessage } from "@/utils/apiErrorMessage";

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

  // Left meanwhile, a late answer must not go over what is shown then
  const isShownRef = useRef(false);
  useEffect(() => {
    isShownRef.current = true;
    return () => {
      isShownRef.current = false;
    };
  }, []);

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
      if (!isShownRef.current) return;
      if (!(await onImported(result))) setError(t("importUrl.errors.noRecipe"));
    } catch (failure) {
      // Only a failed request has a text of its own; anything else is a page we could not get
      setError(isApiRequestError(failure) ? apiErrorMessage(failure, t("importUrl.errors.unreachable")) : t("importUrl.errors.unreachable"));
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <section className="mb-2 flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h2 className="section-title">{t("importUrl.title")}</h2>
        <p className="hint">{t("importUrl.hint")}</p>
      </div>
      <Form
        className="flex flex-col gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <TextField fullWidth value={url} onChange={change} isReadOnly={isImporting} isInvalid={!!error} aria-label={t("importUrl.label")}>
          <Input type="url" inputMode="url" autoComplete="off" placeholder="https://" />
        </TextField>
        {error && <p role="alert" className="text-danger text-sm">{error}</p>}
        <Button type="submit" variant="primary" fullWidth isPending={isImporting} isDisabled={!url.trim()}>
          {!isImporting && <Link2 />}
          {isImporting ? t("importUrl.importing") : t("importUrl.submit")}
        </Button>
      </Form>
      {isImporting && <p className="hint" role="status">{t("importUrl.reading", { host: hostOf(url.trim()) })}</p>}
    </section>
  );
};
