import process from "node:process";
import { healthUrl } from "../lib/config/healthUrl";
import { loadServerConfig } from "../lib/config/loadConfig";

// Docker HEALTHCHECK: same config as the server. No config warnings (runs every 30s), never writes the auth secret
try {
  const response = await fetch(healthUrl(loadServerConfig(process.env, () => {})), { signal: AbortSignal.timeout(4000) });
  process.exit(response.ok ? 0 : 1);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
