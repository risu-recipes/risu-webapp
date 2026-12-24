/** The first version heard since the page was loaded, taken as the one the running app came with */
let firstVersion: string | undefined;
let latestVersion: string | undefined;

/** The instance and, with every connection, the live channel say which build of the app the server has */
export function noteServerVersion(version: string): void {
  firstVersion ??= version;
  latestVersion = version;
}

/** Whether the server was updated since the page was loaded, so this app is the old one */
export const isAppOutdated = (): boolean => latestVersion !== firstVersion;

/** For tests: as after loading the page */
export function forgetServerVersion(): void {
  firstVersion = undefined;
  latestVersion = undefined;
}
