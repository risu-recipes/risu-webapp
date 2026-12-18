import process from "node:process";
import { healthUrl } from "../lib/config/healthUrl";
import { loadConfig } from "../lib/config/loadConfig";

// The container's HEALTHCHECK: reads the same config as the server, so a port from config.yaml counts too. Config
// warnings stay quiet here: the server logs them once, this runs every 30 seconds
try {
  const response = await fetch(healthUrl(loadConfig(process.env, () => {}).server), { signal: AbortSignal.timeout(4000) });
  process.exit(response.ok ? 0 : 1);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
