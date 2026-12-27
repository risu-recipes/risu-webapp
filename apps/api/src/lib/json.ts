/** For untrusted JSON */

export type JsonObject = Record<string, unknown>;

export const isObject = (value: unknown): value is JsonObject => typeof value === "object" && value !== null && !Array.isArray(value);

export const objects = (value: unknown): JsonObject[] => (Array.isArray(value) ? value.filter(isObject) : []);

export const strings = (value: unknown): string[] => (Array.isArray(value) ? value.filter((entry) => typeof entry === "string") : []);

export const text = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

export const nameOf = (value: unknown): string => (isObject(value) ? text(value.name) : "");
