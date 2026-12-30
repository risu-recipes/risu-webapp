import { aiImportLimits } from "@risu/shared/ai";
import { i18n } from "@/i18n/i18n";
import { compressForReading } from "@/utils/photos/compressImage";

export const isPdf = (file: File): boolean => file.type === "application/pdf";

/** The server may read a format that this browser cannot */
const shrunk = (file: File): Promise<Blob> => (isPdf(file) ? Promise.resolve(file) : compressForReading(file).catch(() => file));

/** One after another, as several full size photos at once need too much memory on a phone */
export async function filesToSend(files: File[]): Promise<Blob[]> {
  const sent: Blob[] = [];
  for (const file of files) sent.push(await shrunk(file));
  if (sent.reduce((sum, { size }) => sum + size, 0) > aiImportLimits.totalMb * 1_000_000) {
    throw new Error(i18n.t("ai:form.tooLarge", { max: aiImportLimits.totalMb }));
  }
  return sent;
}
