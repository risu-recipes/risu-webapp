import { rmSync } from "node:fs";
import { e2eDataDir } from "./support/e2eEnv";

// The folder itself is created with the config (see e2eDataDir)
export default function globalSetup() {
  const dataDir = e2eDataDir();
  return () => rmSync(dataDir, { recursive: true, force: true });
}
