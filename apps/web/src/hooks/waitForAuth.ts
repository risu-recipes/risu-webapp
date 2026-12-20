/**
 * What a `useAsync` load returns while the session is still being read: a promise that never settles, so the
 * hook keeps loading, and runs the load again (a new identity) once the viewer is known.
 */
export const waitForAuth = () => new Promise<never>(() => {});
