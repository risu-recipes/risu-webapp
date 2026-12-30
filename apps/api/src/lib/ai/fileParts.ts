import type { AiPart } from "./providers/provider";
import { Buffer } from "node:buffer";
import { CodedHttpException } from "../http/errors";
import { processForReading } from "../images/processImage";

/** What the model of this server can read */
export interface AiReads {
  readsImages: boolean;
  readsPdf: boolean;
}

const isPdf = (bytes: Uint8Array) => Buffer.from(bytes.subarray(0, 5)).toString("latin1") === "%PDF-";

const base64 = (bytes: Uint8Array) => Buffer.from(bytes).toString("base64");

async function partOf(file: File, reads: AiReads): Promise<AiPart> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const pdf = isPdf(bytes);
  if (pdf ? !reads.readsPdf : !reads.readsImages) {
    throw new CodedHttpException(415, "unsupported_image", `The AI model of this server cannot read ${pdf ? "PDF files" : "pictures"}`);
  }
  // The file's own name says nothing about the recipe, but maybe something about the person
  return pdf ? { type: "pdf", name: "recipe.pdf", data: base64(bytes) } : { type: "image", mimeType: "image/jpeg", data: base64(await processForReading(bytes)) };
}

export const fileParts = (files: File[], reads: AiReads): Promise<AiPart[]> => Promise.all(files.map((file) => partOf(file, reads)));
