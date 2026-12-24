import { AsyncLocalStorage } from "node:async_hooks";

export interface ResetLink {
  url: string;
  expiresAt: Date;
}

const collectors = new AsyncLocalStorage<(link: ResetLink) => void>();

/** Runs `fn` and returns the reset link Better Auth made meanwhile (undefined if it made none) */
export async function captureResetLink(fn: () => Promise<unknown>): Promise<ResetLink | undefined> {
  let captured: ResetLink | undefined;
  await collectors.run((link) => {
    captured = link;
  }, fn);
  return captured;
}

/** Whether the reset request in progress comes from an admin (`captureResetLink`) rather than "forgot password" */
export function isAdminResetRequest(): boolean {
  return collectors.getStore() !== undefined;
}

/** For Better Auth's `sendResetPassword`: hands the link to the admin who asked for it; false when nobody is collecting (the link is mailed then) */
export function offerResetLink(link: ResetLink): boolean {
  const collect = collectors.getStore();
  collect?.(link);
  return Boolean(collect);
}
