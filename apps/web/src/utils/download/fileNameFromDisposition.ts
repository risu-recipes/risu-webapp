/** The file name a `Content-Disposition` header asks for; `fallback` when it names none. */
export function fileNameFromDisposition(header: string | null, fallback: string): string {
  const match = header?.match(/filename="?([^";]+)"?/i);
  return match?.[1]?.trim() || fallback;
}
