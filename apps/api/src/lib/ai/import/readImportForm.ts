import type { AiReads } from "../fileParts";
import type { AiImportInput } from "./importWithAi";
import { aiImportLimits } from "@risu/shared/ai";
import { z } from "zod";
import { fileParts } from "../fileParts";

const formSchema = z
  .object({
    text: z.string().trim().max(aiImportLimits.textLength).default(""),
    files: z.array(z.instanceof(File)).max(aiImportLimits.files),
  })
  .refine(({ text, files }) => text !== "" || files.length > 0, "Send a text, a photo or a PDF");

/** `multipart/form-data` with `text` and any number of `files` */
export async function readImportForm(request: Request, reads: AiReads): Promise<AiImportInput> {
  const form = await request.formData().catch(() => new FormData());
  const { text, files } = formSchema.parse({ text: form.get("text") ?? undefined, files: form.getAll("files") });
  return { text, files: await fileParts(files, reads) };
}
