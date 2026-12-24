/** The ids each once and without the missing ones, for `inArray` */
export function distinct(ids: (string | null)[]): string[] {
  return [...new Set(ids)].filter((id) => id !== null);
}
