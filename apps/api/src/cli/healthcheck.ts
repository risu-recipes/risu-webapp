import process from "node:process";
import { healthUrl } from "../lib/config/healthUrl";
import { loadServerConfig } from "../lib/config/loadConfig";

// The container's HEALTHCHECK: reads the same config as the server, so a port from config.yaml counts too. Config
// warnings stay quiet here: the server logs them once, this runs every 30 seconds. It never writes the auth secret.
try {
  const response = await fetch(healthUrl(loadServerConfig(process.env, () => {})), { signal: AbortSignal.timeout(4000) });
  process.exit(response.ok ? 0 : 1);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
