/** First version heard since load, taken as the running app's */
let firstVersion: string | undefined;
let latestVersion: string | undefined;

export function noteServerVersion(version: string): void {
  firstVersion ??= version;
  latestVersion = version;
}

export const isAppOutdated = (): boolean => latestVersion !== firstVersion;

export function forgetServerVersion(): void {
  firstVersion = undefined;
  latestVersion = undefined;
}
