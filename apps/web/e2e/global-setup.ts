import { rmSync } from "node:fs";
import { e2eDataDir } from "./support/e2eEnv";

export default function globalSetup() {
  const dataDir = e2eDataDir();
  return () => rmSync(dataDir, { recursive: true, force: true });
}
