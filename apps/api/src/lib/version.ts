import process from "node:process";
import pkg from "../../package.json";

/** The release version: the image build sets RISU_VERSION from the tag, otherwise the version in package.json (kept equal to the root one) */
export const appVersion: string = process.env.RISU_VERSION?.trim() || pkg.version;
