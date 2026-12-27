/**
 * Never settles, so `useAsync` keeps loading while the session is read; once the viewer is known, `load` has a
 * new identity and runs again
 */
export const waitForAuth = () => new Promise<never>(() => {});
