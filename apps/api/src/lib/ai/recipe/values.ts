export const clip = (text: string, max: number) => text.trim().slice(0, max);

/** What differs only in the spaces around it was not changed */
export const orStored = (text: string, stored: string | undefined): string => (stored?.trim() === text ? stored : text);

export const positive = (value: number) => (Number.isFinite(value) && value > 0 ? value : 0);
