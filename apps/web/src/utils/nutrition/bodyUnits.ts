const cmPerInch = 2.54;
const kgPerPound = 0.45359237;

export function feetAndInches(cm: number): { feet: number; inches: number } {
  const total = Math.round(cm / cmPerInch);
  return { feet: Math.floor(total / 12), inches: total % 12 };
}

/** Whole centimetres, as the profile stores them */
export function cmOf(feet: number, inches: number): number {
  return Math.round((feet * 12 + inches) * cmPerInch);
}

/** Whole pounds */
export function poundsOf(kg: number): number {
  return Math.round(kg / kgPerPound);
}

/** Kilograms to one decimal */
export function kgOf(pounds: number): number {
  return Math.round(pounds * kgPerPound * 10) / 10;
}

/** For error messages, so the ranges are rounded inward: every value inside converts to a valid metric one */
export function imperialRanges(heightCm: { min: number; max: number }, weightKg: { min: number; max: number }) {
  const inches = (total: number) => ({ feet: Math.floor(total / 12), inches: total % 12 });
  return {
    height: { min: inches(Math.ceil(heightCm.min / cmPerInch)), max: inches(Math.floor(heightCm.max / cmPerInch)) },
    weight: { min: Math.ceil(weightKg.min / kgPerPound), max: Math.floor(weightKg.max / kgPerPound) },
  };
}
