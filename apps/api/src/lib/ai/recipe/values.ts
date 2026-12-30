export const clip = (text: string, max: number) => text.trim().slice(0, max);

export const positive = (value: number) => (Number.isFinite(value) && value > 0 ? value : 0);
