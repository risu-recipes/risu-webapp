import type { ImportJob, ImportPreview, ImportRunInput } from "@risu/shared/import";
import { useCallback, useEffect, useRef, useState } from "react";
import { ApiRequestError } from "@/api/client";
import { getImport, runImport, uploadImport } from "@/api/imports";

/** Where the import of a file stands: nothing chosen, reading it, its preview, importing, done, or why it failed */
export type FileImportStep =
  { kind: "choose" } |
  { kind: "reading"; file: File } |
  { kind: "preview"; file: File; preview: ImportPreview } |
  { kind: "refused"; file: File; error: unknown } |
  { kind: "running"; file: File; preview: ImportPreview; job: ImportJob } |
  { kind: "done"; file: File; preview: ImportPreview; job: ImportJob };

/** How often the page asks how far a running import got */
export const pollIntervalMs = 1000;

/** The switches of a preview: on for what the file has, except the meal plan and list, which replace the user's own */
export function defaultChoices(preview: ImportPreview): ImportRunInput {
  return { collections: preview.offers.collections, history: preview.offers.history, planning: false, duplicates: "skip" };
}

/** How many recipes the run creates with these choices */
export function recipesToImport(preview: ImportPreview, choices: ImportRunInput): number {
  return Math.max(0, preview.counts.recipes - (choices.duplicates === "skip" ? preview.duplicateCount : 0));
}

const isFinished = (job: ImportJob) => job.state === "done" || job.state === "failed";

/**
 * Whether asking again may help: the server was not reached, had a problem of its own, or asked to slow down. Any
 * other answer stays the same (a 404 once the server restarted, since jobs live only in its memory).
 */
export function isPollRetryable(error: unknown): boolean {
  if (!(error instanceof ApiRequestError)) return true;
  return error.status === 0 || error.status === 408 || error.status === 429 || error.status >= 500;
}

/**
 * The flow of the import page: `choose` uploads a file and gets its preview (or the reason it was refused),
 * `start` runs it with the choices and then asks the server every second how far it got, until it is done.
 * `reset` goes back to choosing a file. A failure of `start` is thrown for the caller to show.
 * `maxSizeMb` is the server's limit once the page knows it: a larger file is refused here, without sending it.
 */
export function useFileImport(maxSizeMb?: number) {
  const [step, setStep] = useState<FileImportStep>({ kind: "choose" });
  const [choices, setChoices] = useState<ImportRunInput>({ collections: true, history: true, planning: false, duplicates: "skip" });
  const uploadRef = useRef<AbortController | null>(null);

  useEffect(() => () => uploadRef.current?.abort(), []);

  const choose = useCallback(async (file: File) => {
    uploadRef.current?.abort();
    if (maxSizeMb !== undefined && file.size > maxSizeMb * 1024 * 1024) {
      // What the server would answer, but only after the whole file was sent: minutes and mobile data for nothing
      setStep({ kind: "refused", file, error: new ApiRequestError(413, "import_too_large", `The file is larger than ${maxSizeMb} MB`) });
      return;
    }
    const controller = new AbortController();
    uploadRef.current = controller;
    setStep({ kind: "reading", file });
    try {
      const preview = await uploadImport(file, controller.signal);
      setChoices(defaultChoices(preview));
      setStep({ kind: "preview", file, preview });
    } catch (error) {
      if (controller.signal.aborted) return;
      setStep({ kind: "refused", file, error });
    }
  }, [maxSizeMb]);

  const start = useCallback(async () => {
    if (step.kind !== "preview") return;
    const job = await runImport(step.preview.id, choices);
    setStep({ kind: isFinished(job) ? "done" : "running", file: step.file, preview: step.preview, job });
  }, [step, choices]);

  // Asks how far the running import got until it is finished; a request that may work later is tried again on the
  // next tick, one the server refuses for good ends the import as failed
  const runningId = step.kind === "running" ? step.job.id : null;
  useEffect(() => {
    if (!runningId) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    const poll = () => {
      timer = setTimeout(() => {
        getImport(runningId, controller.signal).then((job) => {
          setStep((current) => (current.kind === "running" && current.job.id === job.id ? { ...current, kind: isFinished(job) ? "done" : "running", job } : current));
          if (!isFinished(job)) poll();
        }, (error: unknown) => {
          if (controller.signal.aborted) return;
          if (isPollRetryable(error)) {
            poll();
            return;
          }
          setStep((current) => (current.kind === "running" && current.job.id === runningId ? { ...current, kind: "done", job: { ...current.job, state: "failed" } } : current));
        });
      }, pollIntervalMs);
    };
    poll();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [runningId]);

  const reset = useCallback(() => {
    uploadRef.current?.abort();
    setStep({ kind: "choose" });
  }, []);

  return { step, choices, setChoices, choose, start, reset };
}
