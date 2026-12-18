/** The message of a caught error; `fallback` for anything that is not an Error. */
export function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}
