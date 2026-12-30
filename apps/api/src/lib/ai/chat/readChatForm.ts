import type { AiChatInput } from "@risu/shared/ai";
import type { AiReads } from "../fileParts";
import type { AiPart } from "../providers/provider";
import { aiChatSchema, aiImportLimits } from "@risu/shared/ai";
import { z } from "zod";
import { fileParts } from "../fileParts";

export interface ChatInput extends AiChatInput {
  /** Photos and PDFs of the last message */
  files: AiPart[];
}

/** Room for a long talk and a very long recipe, but not for the megabytes that photos may have */
const maxChatLength = 1_000_000;

const jsonField = z.string().max(maxChatLength, { abort: true }).transform((text, issues) => {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    issues.addIssue("Send JSON");
    return z.NEVER;
  }
});

const formSchema = z
  .object({ chat: jsonField.pipe(aiChatSchema), files: z.array(z.instanceof(File)).max(aiImportLimits.files) })
  .refine(({ chat, files }) => chat.messages.at(-1)?.text !== "" || files.length > 0, "Send a text, a photo or a PDF");

/** `multipart/form-data` with `chat` as JSON and any number of `files` */
export async function readChatForm(request: Request, reads: AiReads): Promise<ChatInput> {
  const form = await request.formData().catch(() => new FormData());
  const { chat, files } = formSchema.parse({ chat: form.get("chat") ?? undefined, files: form.getAll("files") });
  return { ...chat, files: await fileParts(files, reads) };
}
