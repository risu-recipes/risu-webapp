import type { ConfigKey, KeyKind } from "./keys";
import { readFileSync } from "node:fs";
import { parse } from "yaml";
import { configKeys, oidcFields } from "./keys";

export type Env = Record<string, string | undefined>;
export type RawObject = Record<string, unknown>;

export class ConfigError extends Error {
  constructor(readonly problems: string[]) {
    super(`Invalid configuration:\n${problems.map((problem) => `  - ${problem}`).join("\n")}`);
    this.name = "ConfigError";
  }
}

const trueValues = new Set(["true", "1", "yes", "on"]);
const falseValues = new Set(["false", "0", "no", "off"]);

/** Turns an environment string into the value its key expects; throws a message naming the variable */
export function coerce(value: string, kind: KeyKind, name: string): unknown {
  switch (kind) {
    case "number": {
      const trimmed = value.trim();
      const number = Number(trimmed);
      if (trimmed === "" || Number.isNaN(number)) {
        throw new Error(`${name}: "${value}" is not a number`);
      }
      return number;
    }
    case "boolean": {
      const lower = value.trim().toLowerCase();
      if (trueValues.has(lower)) {
        return true;
      }
      if (falseValues.has(lower)) {
        return false;
      }
      throw new Error(`${name}: "${value}" is not a boolean (use true or false)`);
    }
    case "list":
      return value.split(/[\s,]+/).filter(Boolean);
    case "string":
      return value;
  }
}

export function setPath(target: RawObject, path: string[], value: unknown): void {
  let node = target;
  for (const part of path.slice(0, -1)) {
    const next = node[part];
    if (typeof next !== "object" || next === null || Array.isArray(next)) {
      node[part] = {};
    }
    node = node[part] as RawObject;
  }
  node[path.at(-1)!] = value;
}

export function readConfigFile(path: string, required: boolean): RawObject {
  let text: string;
  try {
    text = readFileSync(path, "utf8");
  } catch (error) {
    if (!required && (error as NodeJS.ErrnoException).code === "ENOENT") {
      return {};
    }
    throw new ConfigError([`cannot read config file ${path}: ${(error as Error).message}`]);
  }
  let parsed: unknown;
  try {
    parsed = parse(text);
  } catch (error) {
    throw new ConfigError([`config file ${path} is not valid YAML: ${(error as Error).message}`]);
  }
  if (parsed === null || parsed === undefined) {
    return {};
  }
  if (typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new ConfigError([`config file ${path} must contain a mapping of keys`]);
  }
  return parsed as RawObject;
}

/** The value of NAME, or the content of the file NAME_FILE points to (which wins); undefined when neither is set */
function readVariable(env: Env, name: string, problems: string[]): string | undefined {
  const file = env[`${name}_FILE`];
  if (file) {
    try {
      return readFileSync(file, "utf8").replace(/\r?\n$/, "");
    } catch (error) {
      problems.push(`${name}_FILE: cannot read ${file}: ${(error as Error).message}`);
      return undefined;
    }
  }
  const value = env[name];
  return value === undefined || value === "" ? undefined : value;
}

function applyKey(target: RawObject, key: ConfigKey, env: Env, problems: string[]): void {
  const raw = readVariable(env, key.env, problems);
  if (raw === undefined) {
    return;
  }
  try {
    setPath(target, key.path.split("."), coerce(raw, key.kind, key.env));
  } catch (error) {
    problems.push((error as Error).message);
  }
}

/** RISU_AUTH_OIDC_<index>_<FIELD> into providers[index], on top of what the file already has */
function applyOidc(target: RawObject, env: Env, prefix: string, problems: string[]): void {
  const pattern = new RegExp(`^${prefix}AUTH_OIDC_(\\d+)_([A-Z_]+?)(_FILE)?$`);
  const existing = (target.auth as RawObject | undefined)?.oidc;
  if (existing !== undefined && existing !== null && !Array.isArray(existing)) {
    problems.push("auth.oidc: must be a list of providers");
    return;
  }
  const providers = ((existing as unknown[] | null | undefined) ?? []).map((provider) => ({ ...(provider as RawObject) }));
  const seen = new Set<string>();
  for (const variable of Object.keys(env).sort()) {
    const match = pattern.exec(variable);
    if (!match) {
      continue;
    }
    const [, index, fieldName] = match;
    const name = `${prefix}AUTH_OIDC_${index}_${fieldName}`;
    const field = oidcFields.find((candidate) => candidate.field === fieldName.toLowerCase());
    if (!field) {
      problems.push(`${variable}: unknown OIDC setting "${fieldName.toLowerCase()}"`);
      continue;
    }
    if (seen.has(name)) {
      continue;
    }
    seen.add(name);
    const raw = readVariable(env, name, problems);
    if (raw === undefined) {
      continue;
    }
    try {
      providers[Number(index)] ??= {};
      (providers[Number(index)] as RawObject)[field.field] = coerce(raw, field.kind, name);
    } catch (error) {
      problems.push((error as Error).message);
    }
  }
  if (seen.size > 0) {
    // Array.from visits holes (map skips them), so a provider numbered from 1 gets a named error, not "received undefined"
    setPath(target, ["auth", "oidc"], Array.from(providers, (provider) => provider ?? {}));
  }
}

/** Layers the environment (and *_FILE variants) over the file values */
export function applyEnv(base: RawObject, env: Env, prefix: string): { merged: RawObject; problems: string[] } {
  const merged = structuredClone(base);
  const problems: string[] = [];
  for (const key of configKeys) {
    applyKey(merged, key, env, problems);
  }
  applyOidc(merged, env, prefix, problems);
  return { merged, problems };
}
