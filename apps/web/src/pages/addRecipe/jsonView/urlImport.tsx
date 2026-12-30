import type { ImportedRecipeResult } from "@risu/shared/recipe";
import type { FC } from "react";
import type { ImportWithAiState } from "@/pages/importWithAi/importWithAi";
import { Button, Form, Input, TextField } from "@heroui/react";
import { Bot, Link2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { isApiRequestError } from "@/api/client";
import { importRecipeFromUrl } from "@/api/recipes";
import { apiErrorMessage } from "@/utils/apiErrorMessage";

interface UrlImportProps {
  /** False when unusable */
  onImported: (result: ImportedRecipeResult) => Promise<boolean>;
  canUseAi: boolean;
}

/** The page can be opened, so AI gets the link; otherwise it needs a text or a picture */
const aiWays: Record<string, "readPage" | "pasteText"> = {
  no_recipe_found: "readPage",
  site_refused: "pasteText",
  page_too_large: "pasteText",
  not_a_web_page: "pasteText",
};

/** Falls back to the typed text if not a readable link */
function hostOf(text: string): string {
  try {
    return new URL(text).hostname.replace(/^www\./, "");
  } catch {
    return text;
  }
}

/** Nothing is saved; the form opens filled in */
export const UrlImport: FC<UrlImportProps> = ({ onImported, canUseAi }) => {
  const { t } = useTranslation("editor");
  const [url, setUrl] = useState("");
  const [isImporting, setIsImporting] = useState(false);
  const [error, setError] = useState("");
  const [aiWay, setAiWay] = useState<"readPage" | "pasteText">();
  const navigate = useNavigate();

  // A late answer must not overwrite what is shown after leaving
  const isShownRef = useRef(false);
  useEffect(() => {
    isShownRef.current = true;
    return () => {
      isShownRef.current = false;
    };
  }, []);

  const clearError = () => {
    setError("");
    setAiWay(undefined);
  };

  const change = (value: string) => {
    setUrl(value);
    clearError();
  };

  const submit = async () => {
    const link = url.trim();
    if (!link || isImporting) return;
    setIsImporting(true);
    clearError();
    try {
      const result = await importRecipeFromUrl(link);
      if (!isShownRef.current) return;
      if (!(await onImported(result))) {
        setError(t("importUrl.errors.noRecipe"));
        setAiWay("readPage");
      }
    } catch (failure) {
      // Only a failed request has a text of its own; anything else is a page we could not get
      setAiWay(isApiRequestError(failure) ? aiWays[failure.code ?? ""] : undefined);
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
        {canUseAi && aiWay && (
          <Button variant="primary" fullWidth onPress={() => navigate("/add-recipe/ai", { state: aiWay === "readPage" ? { link: url.trim() } satisfies ImportWithAiState : null })}>
            <Bot />
            {t(`importUrl.${aiWay}`)}
          </Button>
        )}
        <Button type="submit" variant={canUseAi && aiWay ? "secondary" : "primary"} fullWidth isPending={isImporting} isDisabled={!url.trim()}>
          {!isImporting && <Link2 />}
          {isImporting ? t("importUrl.importing") : t(error ? "importUrl.again" : "importUrl.submit")}
        </Button>
      </Form>
      {isImporting && <p className="hint" role="status">{t("importUrl.reading", { host: hostOf(url.trim()) })}</p>}
    </section>
  );
};
