import type { ImportWithAiState } from "./importWithAi";
import type { OpenRecipe } from "./useImportedRecipe";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router";
import { importWithAi } from "@/api/ai";
import { apiErrorMessage } from "@/utils/apiErrorMessage";
import { coverFile } from "../addRecipe/utils/coverFile";
import { filesToSend } from "./aiForm/filesToSend";

interface AiImportInput {
  files: { file: File }[];
  onRecipe: OpenRecipe;
  onAnswer: () => void;
}

/** What was entered stays through a failure, to try again */
export function useAiImport({ files, onRecipe, onAnswer }: AiImportInput) {
  const { t } = useTranslation("ai");
  const navigate = useNavigate();
  const location = useLocation();
  const [link] = useState(() => (location.state as ImportWithAiState | null)?.link);
  const [text, setText] = useState(link ?? "");
  const [step, setStep] = useState<"form" | "reading" | "failed">(link ? "reading" : "form");
  const [problem, setProblem] = useState("");
  const requestRef = useRef<AbortController | null>(null);

  const start = async () => {
    const request = new AbortController();
    requestRef.current = request;
    setStep("reading");
    let found: string | undefined;
    try {
      const sent = await filesToSend(files.map(({ file }) => file));
      if (request.signal.aborted) return;
      const result = await importWithAi({ text: text.trim(), files: sent }, request.signal);
      if (request.signal.aborted) return;
      found = result.recipe === null
        ? result.reason || t("failed.text")
        : onRecipe(JSON.stringify(result.recipe), { cover: coverFile(result), estimated: result.estimated });
    } catch (error) {
      if (request.signal.aborted) return;
      console.error(error);
      found = apiErrorMessage(error, t("failed.text"));
    }
    onAnswer();
    if (found === undefined) return;
    setProblem(found);
    setStep("failed");
  };

  // Leaving ends the request. The timer lets a second mount in development start only once.
  const startRef = useRef(start);
  startRef.current = start;
  useEffect(() => {
    const timer = link === undefined ? undefined : setTimeout(() => {
      // Going back to this page later must not ask again
      navigate(".", { replace: true, state: null });
      void startRef.current();
    });
    return () => {
      clearTimeout(timer);
      requestRef.current?.abort();
    };
  }, [link, navigate]);

  const cancel = () => {
    requestRef.current?.abort();
    setStep("form");
  };

  return { step, problem, text, setText, start, cancel, backToForm: () => setStep("form") };
}
