/** Reading JSON that others wrote: nothing about its shape is known until it is checked */

export type JsonObject = Record<string, unknown>;

export const isObject = (value: unknown): value is JsonObject => typeof value === "object" && value !== null && !Array.isArray(value);

/** The objects of a list; anything that is not a list counts as an empty one */
export const objects = (value: unknown): JsonObject[] => (Array.isArray(value) ? value.filter(isObject) : []);

/** The strings of a list; anything that is not a list counts as an empty one */
export const strings = (value: unknown): string[] => (Array.isArray(value) ? value.filter((entry) => typeof entry === "string") : []);

/** The trimmed text; "" for anything that is not text */
export const text = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

/** The text in the `name` of an object, "" without one */
export const nameOf = (value: unknown): string => (isObject(value) ? text(value.name) : "");
