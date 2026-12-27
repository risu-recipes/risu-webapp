import { AsyncLocalStorage } from "node:async_hooks";

export interface ResetLink {
  url: string;
  expiresAt: Date;
}

const collectors = new AsyncLocalStorage<(link: ResetLink) => void>();

export async function captureResetLink(fn: () => Promise<unknown>): Promise<ResetLink | undefined> {
  let captured: ResetLink | undefined;
  await collectors.run((link) => {
    captured = link;
  }, fn);
  return captured;
}

export function isAdminResetRequest(): boolean {
  return collectors.getStore() !== undefined;
}

/** False if no admin is collecting; then it is mailed */
export function offerResetLink(link: ResetLink): boolean {
  const collect = collectors.getStore();
  collect?.(link);
  return Boolean(collect);
}
