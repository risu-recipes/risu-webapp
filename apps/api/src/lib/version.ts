import process from "node:process";
import pkg from "../../package.json";

/** Image build sets RISU_VERSION from the tag; package.json version is kept equal to the root one */
export const appVersion: string = process.env.RISU_VERSION?.trim() || pkg.version;
