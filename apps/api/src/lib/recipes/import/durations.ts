const pattern = /^P(?:(\d+(?:[.,]\d+)?)Y)?(?:(\d+(?:[.,]\d+)?)M)?(?:(\d+(?:[.,]\d+)?)W)?(?:(\d+(?:[.,]\d+)?)D)?(?:T(?:(\d+(?:[.,]\d+)?)H)?(?:(\d+(?:[.,]\d+)?)M)?(?:(\d+(?:[.,]\d+)?)S)?)?$/i;

const seconds = [365 * 86400, 30 * 86400, 7 * 86400, 86400, 3600, 60, 1];

/** An ISO 8601 duration such as PT1H30M or P1DT2H in seconds; undefined for anything else (and for zero or nothing) */
export function parseIsoDuration(value: unknown): number | undefined {
  if (typeof value !== "string") {
    return undefined;
  }
  const match = pattern.exec(value.trim());
  if (!match) {
    return undefined;
  }
  const total = match.slice(1).reduce((sum, part, index) => sum + (part ? Number(part.replace(",", ".")) * seconds[index]! : 0), 0);
  return total > 0 ? Math.round(total) : undefined;
}
