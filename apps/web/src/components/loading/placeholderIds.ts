/** Keys for `count` placeholder items; they never reorder, so a plain number is as stable as any key. */
export const placeholderIds = (count: number): string[] => Array.from({ length: count }, (_, index) => `placeholder-${index}`);
