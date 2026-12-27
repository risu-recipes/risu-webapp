/** Placeholders never reorder, so index keys are stable */
export const placeholderIds = (count: number): string[] => Array.from({ length: count }, (_, index) => `placeholder-${index}`);
