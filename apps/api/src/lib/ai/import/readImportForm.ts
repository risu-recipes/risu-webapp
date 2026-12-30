import type { AiPart } from "../providers/provider";
import type { AiImportInput } from "./importWithAi";
import { Buffer } from "node:buffer";
import { aiImportLimits } from "@risu/shared/ai";
import { z } from "zod";
import { CodedHttpException } from "../../http/errors";
import { processForReading } from "../../images/processImage";

const formSchema = z
  .object({
    text: z.string().trim().max(aiImportLimits.textLength).default(""),
    files: z.array(z.instanceof(File)).max(aiImportLimits.files),
  })
  .refine(({ text, files }) => text !== "" || files.length > 0, "Send a text, a photo or a PDF");

const isPdf = (bytes: Uint8Array) => Buffer.from(bytes.subarray(0, 5)).toString("latin1") === "%PDF-";

const base64 = (bytes: Uint8Array) => Buffer.from(bytes).toString("base64");

async function partOf(file: File, reads: { readsImages: boolean; readsPdf: boolean }): Promise<AiPart> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const pdf = isPdf(bytes);
  if (pdf ? !reads.readsPdf : !reads.readsImages) {
    throw new CodedHttpException(415, "unsupported_image", `The AI model of this server cannot read ${pdf ? "PDF files" : "pictures"}`);
  }
  // The file's own name says nothing about the recipe, but maybe something about the person
  return pdf ? { type: "pdf", name: "recipe.pdf", data: base64(bytes) } : { type: "image", mimeType: "image/jpeg", data: base64(await processForReading(bytes)) };
}

/** `multipart/form-data` with `text` and any number of `files` */
export async function readImportForm(request: Request, reads: { readsImages: boolean; readsPdf: boolean }): Promise<AiImportInput> {
  const form = await request.formData().catch(() => new FormData());
  const { text, files } = formSchema.parse({ text: form.get("text") ?? undefined, files: form.getAll("files") });
  return { text, files: await Promise.all(files.map((file) => partOf(file, reads))) };
}
