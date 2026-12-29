import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { branding } from "@risu/shared/branding";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { loadConfig, loadServerConfig } from "./loadConfig";
import { ConfigError } from "./sources";

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "risu-config-"));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

const minimal = () => ({
  RISU_SERVER_PUBLIC_URL: "https://recipes.example.com",
  RISU_STORAGE_DATA_DIR: dir,
});

function writeYaml(text: string, name = "config.yaml"): string {
  const path = join(dir, name);
  writeFileSync(path, text);
  return path;
}

function problemsOf(env: Record<string, string>): string {
  try {
    loadConfig(env);
  } catch (error) {
    expect(error).toBeInstanceOf(ConfigError);
    return (error as Error).message;
  }
  throw new Error("expected loadConfig to throw");
}

describe("defaults", () => {
  it("applies the documented defaults when only the required keys are set", () => {
    const config = loadConfig(minimal());
    expect(config.server).toMatchObject({ port: 3000, host: "0.0.0.0", timezone: "UTC", trusted_proxies: [], web_dir: "" });
    expect(config.server).toMatchObject({ log_level: "info", log_format: "text", log_keep_days: 14, log_keep_entries: 10_000 });
    expect(config.storage.max_upload_mb).toBe(10);
    expect(config.storage.max_import_mb).toBe(500);
    expect(config.storage.backups.keep).toBe(5);
    expect(config.storage.backups.scheduled).toBe(true);
    expect(config.storage.backups.scheduled_keep).toBe(7);
    expect(config.auth).toMatchObject({ session_days: 30, password_login: true, oidc: [] });
    expect(config.auth.rate_limit).toEqual({ enabled: true, api_key_per_minute: 120, uploads_per_10_minutes: 30 });
    expect(config.email.smtp).toMatchObject({ host: "", port: 587, security: "starttls" });
    expect(config.defaults).toMatchObject({ instance_name: branding.name, language: "en", registration: "invite", public_content: false });
    expect(config.recipes).toEqual({ import_allow_private_targets: false });
    expect(config.webhooks).toMatchObject({ enabled: true, allow_private_targets: false, timeout_seconds: 10 });
  });

  it("derives the database and images paths from the data dir", () => {
    const config = loadConfig(minimal());
    expect(config.storage.database_file).toBe(join(dir, "risu.db"));
    expect(config.storage.images_dir).toBe(join(dir, "images"));
  });

  it("keeps explicit database and images paths", () => {
    const config = loadConfig({ ...minimal(), RISU_STORAGE_DATABASE_FILE: "/x/db.sqlite", RISU_STORAGE_IMAGES_DIR: "/x/img" });
    expect(config.storage.database_file).toBe("/x/db.sqlite");
    expect(config.storage.images_dir).toBe("/x/img");
  });

  it("returns a deeply frozen object", () => {
    const config = loadConfig(minimal());
    expect(Object.isFrozen(config)).toBe(true);
    expect(Object.isFrozen(config.server)).toBe(true);
    expect(Object.isFrozen(config.server.trusted_proxies)).toBe(true);
  });
});

describe("config file", () => {
  it("reads <data_dir>/config.yaml", () => {
    writeYaml("server:\n  public_url: https://file.example.com\n  port: 8080\n");
    const config = loadConfig({ RISU_STORAGE_DATA_DIR: dir });
    expect(config.server.public_url).toBe("https://file.example.com");
    expect(config.server.port).toBe(8080);
  });

  it("starts without a file", () => {
    expect(() => loadConfig(minimal())).not.toThrow();
  });

  it("reads the file named by RISU_CONFIG_FILE", () => {
    const path = writeYaml("server:\n  public_url: https://other.example.com\n", "other.yaml");
    const config = loadConfig({ RISU_CONFIG_FILE: path, RISU_STORAGE_DATA_DIR: dir });
    expect(config.server.public_url).toBe("https://other.example.com");
  });

  it("fails when RISU_CONFIG_FILE points to a missing file", () => {
    expect(problemsOf({ ...minimal(), RISU_CONFIG_FILE: join(dir, "missing.yaml") })).toContain("cannot read config file");
  });

  it("accepts an empty file", () => {
    writeYaml("# only comments\n");
    expect(() => loadConfig(minimal())).not.toThrow();
  });

  it("reports invalid YAML", () => {
    writeYaml("server: [unclosed\n");
    expect(problemsOf(minimal())).toContain("not valid YAML");
  });

  it("rejects a file that is not a mapping", () => {
    writeYaml("- a\n- b\n");
    expect(problemsOf(minimal())).toContain("must contain a mapping");
  });

  it("rejects unknown keys, naming them", () => {
    writeYaml("server:\n  prot: 80\n");
    expect(problemsOf(minimal())).toContain("prot");
  });

  it("rejects unknown top-level sections", () => {
    writeYaml("serverr: {}\n");
    expect(problemsOf(minimal())).toContain("serverr");
  });

  it("reads lists and nested keys from the file", () => {
    writeYaml([
      "server:",
      "  public_url: https://r.example.com",
      "  trusted_proxies: [10.0.0.0/8, 172.16.0.0/12]",
      "storage:",
      "  backups:",
      "    keep: 2",
      "",
    ].join("\n"));
    const config = loadConfig({ RISU_STORAGE_DATA_DIR: dir });
    expect(config.server.trusted_proxies).toEqual(["10.0.0.0/8", "172.16.0.0/12"]);
    expect(config.storage.backups.keep).toBe(2);
  });
});

describe("environment variables", () => {
  it("win over the file", () => {
    writeYaml("server:\n  public_url: https://file.example.com\n  port: 8080\n  host: 127.0.0.1\n");
    const config = loadConfig({ ...minimal(), RISU_SERVER_PORT: "9000" });
    expect(config.server.port).toBe(9000);
    expect(config.server.public_url).toBe("https://recipes.example.com");
    expect(config.server.host).toBe("127.0.0.1");
  });

  it("ignore empty values", () => {
    writeYaml("server:\n  port: 8080\n");
    expect(loadConfig({ ...minimal(), RISU_SERVER_PORT: "" }).server.port).toBe(8080);
  });

  it("stop the app for a name that sets nothing, so a mistyped switch is not believed to be off", () => {
    const problems = problemsOf({ ...minimal(), RISU_AUTH_PASSWORD_LOGN: "false", RISU_MCP_ENABLE: "false", RISU_AUTH_OIDC_CLIENT_ID: "x", RISU_AUTH_SECRET_FILEE: "/run/secrets/x" });
    for (const name of ["RISU_AUTH_PASSWORD_LOGN", "RISU_MCP_ENABLE", "RISU_AUTH_OIDC_CLIENT_ID", "RISU_AUTH_SECRET_FILEE"]) {
      expect(problems).toContain(`${name}: no setting has this name`);
    }
  });

  it("leave alone what is no setting: the config file's place, the image's version, the tests' own and other programs' variables", () => {
    writeYaml("");
    const others = { RISU_CONFIG_FILE: join(dir, "config.yaml"), RISU_VERSION: "1.2.3", RISU_E2E_PORT: "5311", RISUS_OTHER: "x", PATH: "/usr/bin" };
    expect(() => loadConfig({ ...minimal(), ...others })).not.toThrow();
  });

  it("leave alone the names Kubernetes and Docker links give a pod for a service called risu, but not a mistyped port", () => {
    const service = {
      RISU_SERVICE_HOST: "10.96.12.7",
      RISU_SERVICE_PORT: "80",
      RISU_SERVICE_PORT_HTTP: "80",
      RISU_PORT: "tcp://10.96.12.7:80",
      RISU_PORT_80_TCP: "tcp://10.96.12.7:80",
      RISU_PORT_80_TCP_PROTO: "tcp",
      RISU_PORT_80_TCP_PORT: "80",
      RISU_PORT_80_TCP_ADDR: "10.96.12.7",
      RISU_WEB_SERVICE_HOST: "10.96.12.8",
      RISU_WEB_PORT: "tcp://10.96.12.8:3000",
    };
    expect(() => loadConfig({ ...minimal(), ...service })).not.toThrow();
    expect(problemsOf({ ...minimal(), RISU_SEVER_PORT: "8080" })).toContain("RISU_SEVER_PORT: no setting has this name");
  });

  it("take the time zone by the rule's name too, which wins over TZ", () => {
    expect(loadConfig({ ...minimal(), RISU_SERVER_TIMEZONE: "Europe/Vienna" }).server.timezone).toBe("Europe/Vienna");
    expect(loadConfig({ ...minimal(), RISU_SERVER_TIMEZONE: "Europe/Vienna", TZ: "Europe/Berlin" }).server.timezone).toBe("Europe/Vienna");
    expect(problemsOf({ ...minimal(), RISU_SERVER_TIMEZONE: "Mars/Base" })).toContain("server.timezone");
  });

  it("use TZ for the time zone", () => {
    expect(loadConfig({ ...minimal(), TZ: "Europe/Berlin" }).server.timezone).toBe("Europe/Berlin");
  });

  it("ignore a TZ that is not an IANA name, with a warning, and keep the file's or the default time zone", () => {
    for (const tz of ["UTC0", "CET-1CEST", ":Europe/Berlin", "+01:00", "Mars/Base"]) {
      const warnings: string[] = [];
      expect(loadConfig({ ...minimal(), TZ: tz }, (message) => warnings.push(message)).server.timezone).toBe("UTC");
      expect(warnings).toEqual([expect.stringContaining(`TZ="${tz}" is not an IANA time zone name`)]);
    }
    writeYaml("server:\n  timezone: Europe/Vienna\n");
    expect(loadConfig({ ...minimal(), TZ: "UTC0" }, () => {}).server.timezone).toBe("Europe/Vienna");
  });

  it("warn about nothing for an IANA TZ", () => {
    const warnings: string[] = [];
    loadConfig({ ...minimal(), TZ: "Europe/Berlin" }, (message) => warnings.push(message));
    expect(warnings).toEqual([]);
  });

  it("coerce numbers", () => {
    const config = loadConfig({ ...minimal(), RISU_STORAGE_MAX_UPLOAD_MB: "2.5", RISU_STORAGE_MAX_IMPORT_MB: "50", RISU_AUTH_SESSION_DAYS: " 7 " });
    expect(config.storage.max_upload_mb).toBe(2.5);
    expect(config.storage.max_import_mb).toBe(50);
    expect(config.auth.session_days).toBe(7);
  });

  it("coerce booleans", () => {
    const config = loadConfig({ ...minimal(), RISU_AUTH_PASSWORD_LOGIN: "false", RISU_DEFAULTS_PUBLIC_CONTENT: "YES", RISU_API_ENABLED: "0" });
    expect(config.auth.password_login).toBe(false);
    expect(config.defaults.public_content).toBe(true);
    expect(config.api.enabled).toBe(false);
  });

  it("serves the API docs unless switched off", () => {
    expect(loadConfig(minimal()).api.docs_enabled).toBe(true);
    expect(loadConfig({ ...minimal(), RISU_API_DOCS_ENABLED: "false" }).api.docs_enabled).toBe(false);
  });

  it("coerce comma or space separated lists", () => {
    expect(loadConfig({ ...minimal(), RISU_SERVER_TRUSTED_PROXIES: "10.0.0.1, 10.0.0.2 192.168.0.0/16" }).server.trusted_proxies)
      .toEqual(["10.0.0.1", "10.0.0.2", "192.168.0.0/16"]);
  });

  it("name the variable when a number is invalid", () => {
    expect(problemsOf({ ...minimal(), RISU_SERVER_PORT: "abc" })).toContain("RISU_SERVER_PORT: \"abc\" is not a number");
  });

  it("name the variable when a boolean is invalid", () => {
    expect(problemsOf({ ...minimal(), RISU_AUTH_PASSWORD_LOGIN: "maybe" })).toContain("RISU_AUTH_PASSWORD_LOGIN");
  });
});

describe("_FILE variables", () => {
  it("read the value from the file and strip the trailing newline", () => {
    const path = join(dir, "password");
    writeFileSync(path, "s3cret\n");
    const config = loadConfig({ ...minimal(), RISU_EMAIL_SMTP_PASSWORD_FILE: path });
    expect(config.email.smtp.password).toBe("s3cret");
  });

  it("win over the plain variable", () => {
    const path = join(dir, "password");
    writeFileSync(path, "from-file");
    const config = loadConfig({ ...minimal(), RISU_EMAIL_SMTP_PASSWORD: "plain", RISU_EMAIL_SMTP_PASSWORD_FILE: path });
    expect(config.email.smtp.password).toBe("from-file");
  });

  it("coerce like the plain variable", () => {
    const path = join(dir, "port");
    writeFileSync(path, "4000\n");
    expect(loadConfig({ ...minimal(), RISU_SERVER_PORT_FILE: path }).server.port).toBe(4000);
  });

  it("supply the auth secret", () => {
    const path = join(dir, "auth_secret");
    const secret = "a".repeat(40);
    writeFileSync(path, secret);
    const config = loadConfig({ ...minimal(), RISU_AUTH_SECRET_FILE: path });
    expect(config.auth.secret).toBe(secret);
  });

  it("name the variable when the file is missing", () => {
    expect(problemsOf({ ...minimal(), RISU_AUTH_SECRET_FILE: join(dir, "nope") })).toContain("RISU_AUTH_SECRET_FILE: cannot read");
  });
});

describe("validation", () => {
  it("requires server.public_url and names it with its variable", () => {
    const message = problemsOf({ RISU_STORAGE_DATA_DIR: dir });
    expect(message).toContain("server.public_url (RISU_SERVER_PUBLIC_URL)");
  });

  it("rejects a public_url that is not http(s)", () => {
    expect(problemsOf({ ...minimal(), RISU_SERVER_PUBLIC_URL: "ftp://x.example.com" })).toContain("server.public_url");
  });

  it("rejects an initial admin with an invalid email or a password of the wrong length, and takes none", () => {
    expect(problemsOf({ ...minimal(), RISU_AUTH_INITIAL_ADMIN_EMAIL: "not-an-email", RISU_AUTH_INITIAL_ADMIN_PASSWORD: "correct horse battery" })).toContain("auth.initial_admin.email (RISU_AUTH_INITIAL_ADMIN_EMAIL)");
    expect(problemsOf({ ...minimal(), RISU_AUTH_INITIAL_ADMIN_EMAIL: "admin@example.com", RISU_AUTH_INITIAL_ADMIN_PASSWORD: "short" })).toContain("auth.initial_admin.password (RISU_AUTH_INITIAL_ADMIN_PASSWORD)");
    expect(problemsOf({ ...minimal(), RISU_AUTH_INITIAL_ADMIN_PASSWORD: "x".repeat(129) })).toContain("auth.initial_admin.password");
    expect(loadConfig(minimal()).auth.initial_admin).toEqual({ email: "", password: "" });
  });

  it("has the demo mode off unless it gets the login it shows", () => {
    expect(loadConfig(minimal()).demo).toEqual({ enabled: false, email: "", password: "" });
    const login = { RISU_DEMO_EMAIL: "demo@example.com", RISU_DEMO_PASSWORD: "demo-password" };
    expect(loadConfig({ ...minimal(), RISU_DEMO_ENABLED: "true", ...login }).demo).toEqual({ enabled: true, email: "demo@example.com", password: "demo-password" });
    expect(problemsOf({ ...minimal(), RISU_DEMO_ENABLED: "true", RISU_DEMO_PASSWORD: "demo-password" })).toContain("demo.email (RISU_DEMO_EMAIL)");
    expect(problemsOf({ ...minimal(), RISU_DEMO_ENABLED: "true", RISU_DEMO_EMAIL: "demo@example.com" })).toContain("demo.password (RISU_DEMO_PASSWORD)");
  });

  it("rejects an out-of-range port", () => {
    expect(problemsOf({ ...minimal(), RISU_SERVER_PORT: "70000" })).toContain("server.port (RISU_SERVER_PORT)");
  });

  it("reads the log settings from the file and the environment", () => {
    writeYaml("server:\n  log_level: debug\n  log_keep_days: 3\n");
    const config = loadConfig({ ...minimal(), RISU_SERVER_LOG_FORMAT: "json", RISU_SERVER_LOG_KEEP_ENTRIES: "0" });
    expect(config.server).toMatchObject({ log_level: "debug", log_format: "json", log_keep_days: 3, log_keep_entries: 0 });
    expect(loadConfig({ ...minimal(), RISU_SERVER_LOG_LEVEL: "error" }).server.log_level).toBe("error");
  });

  it("rejects an unknown log level or format and retention out of range", () => {
    expect(problemsOf({ ...minimal(), RISU_SERVER_LOG_LEVEL: "loud" })).toContain("server.log_level (RISU_SERVER_LOG_LEVEL)");
    expect(problemsOf({ ...minimal(), RISU_SERVER_LOG_FORMAT: "xml" })).toContain("server.log_format");
    expect(problemsOf({ ...minimal(), RISU_SERVER_LOG_KEEP_DAYS: "0" })).toContain("server.log_keep_days");
    expect(problemsOf({ ...minimal(), RISU_SERVER_LOG_KEEP_ENTRIES: "-1" })).toContain("server.log_keep_entries");
  });

  it("limits live connections for the whole server, 1000 by default", () => {
    expect(loadConfig(minimal()).server.max_live_connections).toBe(1000);
    expect(loadConfig({ ...minimal(), RISU_SERVER_MAX_LIVE_CONNECTIONS: "50" }).server.max_live_connections).toBe(50);
    expect(problemsOf({ ...minimal(), RISU_SERVER_MAX_LIVE_CONNECTIONS: "0" })).toContain("server.max_live_connections (RISU_SERVER_MAX_LIVE_CONNECTIONS)");
  });

  it("rejects an unknown time zone in the config file", () => {
    writeYaml("server:\n  timezone: Mars/Base\n");
    expect(problemsOf(minimal())).toContain("server.timezone");
  });

  it("rejects an auth secret shorter than 32 characters", () => {
    expect(problemsOf({ ...minimal(), RISU_AUTH_SECRET: "short" })).toContain("auth.secret (RISU_AUTH_SECRET): must be at least 32 characters");
  });

  it("requires email.from when SMTP is on", () => {
    expect(problemsOf({ ...minimal(), RISU_EMAIL_SMTP_HOST: "smtp.example.com" })).toContain("email.from");
  });

  it("rejects an unknown registration mode", () => {
    expect(problemsOf({ ...minimal(), RISU_DEFAULTS_REGISTRATION: "everyone" })).toContain("defaults.registration");
  });

  it("takes the two configurable rate limits as positive whole numbers within their caps", () => {
    const config = loadConfig({ ...minimal(), RISU_AUTH_RATE_LIMIT_API_KEY_PER_MINUTE: "600", RISU_AUTH_RATE_LIMIT_UPLOADS_PER_10_MINUTES: "100" });
    expect(config.auth.rate_limit).toMatchObject({ api_key_per_minute: 600, uploads_per_10_minutes: 100 });
    for (const value of ["0", "-5", "2.5", "10001"]) {
      expect(problemsOf({ ...minimal(), RISU_AUTH_RATE_LIMIT_API_KEY_PER_MINUTE: value })).toContain("auth.rate_limit.api_key_per_minute (RISU_AUTH_RATE_LIMIT_API_KEY_PER_MINUTE)");
    }
    for (const value of ["0", "1001"]) {
      expect(problemsOf({ ...minimal(), RISU_AUTH_RATE_LIMIT_UPLOADS_PER_10_MINUTES: value })).toContain("auth.rate_limit.uploads_per_10_minutes (RISU_AUTH_RATE_LIMIT_UPLOADS_PER_10_MINUTES)");
    }
  });

  it("reads the rate limits from the config file", () => {
    writeYaml("auth:\n  rate_limit:\n    enabled: false\n    api_key_per_minute: 30\n");
    expect(loadConfig(minimal()).auth.rate_limit).toEqual({ enabled: false, api_key_per_minute: 30, uploads_per_10_minutes: 30 });
  });

  it("lists every problem at once", () => {
    const message = problemsOf({ RISU_STORAGE_DATA_DIR: dir, RISU_SERVER_PORT: "abc", RISU_AUTH_SECRET: "short" });
    expect(message).toContain("RISU_SERVER_PORT");
    expect(message).toContain("auth.secret");
    expect(message).toContain("server.public_url");
  });
});

describe("auth secret", () => {
  it("is generated on first start and saved with 0600", () => {
    const config = loadConfig(minimal());
    expect(config.auth.secret.length).toBeGreaterThanOrEqual(32);
    const path = join(dir, "secret");
    expect(readFileSync(path, "utf8").trim()).toBe(config.auth.secret);
    expect(statSync(path).mode & 0o777).toBe(0o600);
  });

  it("is reused on the next start", () => {
    expect(loadConfig(minimal()).auth.secret).toBe(loadConfig(minimal()).auth.secret);
  });

  it("creates the data dir when it does not exist yet", () => {
    const nested = join(dir, "a", "b");
    loadConfig({ ...minimal(), RISU_STORAGE_DATA_DIR: nested });
    expect(statSync(join(nested, "secret")).isFile()).toBe(true);
  });

  it("is neither read nor written for the health check's server section", () => {
    const server = loadServerConfig({ ...minimal(), RISU_SERVER_PORT: "4321" });
    expect(server.port).toBe(4321);
    expect(() => statSync(join(dir, "secret"))).toThrow();
  });

  it("is not generated when one is configured", () => {
    const secret = "b".repeat(32);
    const config = loadConfig({ ...minimal(), RISU_AUTH_SECRET: secret });
    expect(config.auth.secret).toBe(secret);
    expect(() => statSync(join(dir, "secret"))).toThrow();
  });

  it("reports a data folder it cannot write as a configuration problem", () => {
    const locked = join(dir, "locked");
    mkdirSync(locked);
    chmodSync(locked, 0o500);
    try {
      expect(problemsOf({ ...minimal(), RISU_STORAGE_DATA_DIR: locked })).toContain("cannot read or write the auth secret");
    } finally {
      chmodSync(locked, 0o700);
    }
  });

  it("is not generated when the config is invalid", () => {
    expect(() => loadConfig({ RISU_STORAGE_DATA_DIR: dir })).toThrow();
    expect(() => statSync(join(dir, "secret"))).toThrow();
  });
});

describe("instance defaults", () => {
  it("follow the admin settings' rules, so a stored seed can always be read back", () => {
    expect(problemsOf({ ...minimal(), RISU_DEFAULTS_INSTANCE_NAME: "x".repeat(61) })).toContain("defaults.instance_name");
    expect(problemsOf({ ...minimal(), RISU_DEFAULTS_LANGUAGE: "e" })).toContain("defaults.language");
    // Any other language would silently give English mails and defaults
    expect(problemsOf({ ...minimal(), RISU_DEFAULTS_LANGUAGE: "fr" })).toContain("defaults.language");
    expect(loadConfig({ ...minimal(), RISU_DEFAULTS_LANGUAGE: "de" }).defaults.language).toBe("de");
  });
});

describe("public_url", () => {
  it("must not contain a path", () => {
    expect(problemsOf({ ...minimal(), RISU_SERVER_PUBLIC_URL: "https://example.com/recipes" })).toContain("must not contain a path");
    expect(loadConfig({ ...minimal(), RISU_SERVER_PUBLIC_URL: "https://example.com/" }).server.public_url).toBeDefined();
  });
});

function oidcEnv(index: number, id: string): Record<string, string> {
  const prefix = `RISU_AUTH_OIDC_${index}_`;
  return {
    [`${prefix}ID`]: id,
    [`${prefix}NAME`]: "SSO",
    [`${prefix}DISCOVERY_URL`]: "https://auth.example.com/.well-known/openid-configuration",
    [`${prefix}CLIENT_ID`]: "id",
    [`${prefix}CLIENT_SECRET`]: "secret",
  };
}

describe("OIDC providers", () => {
  const provider = [
    "auth:",
    "  oidc:",
    "    - id: authentik",
    "      name: Authentik",
    "      discovery_url: https://auth.example.com/.well-known/openid-configuration",
    "      client_id: abc",
    "      client_secret: def",
    "",
  ].join("\n");

  it("reads the list from the file and applies defaults", () => {
    writeYaml(provider);
    const [first] = loadConfig(minimal()).auth.oidc;
    expect(first).toMatchObject({ id: "authentik", scopes: ["openid", "email", "profile"], allow_sign_up: false, trust_email: false, admin_group: "" });
  });

  it("builds providers from numbered variables", () => {
    const config = loadConfig({
      ...minimal(),
      RISU_AUTH_OIDC_0_ID: "google",
      RISU_AUTH_OIDC_0_NAME: "Google",
      RISU_AUTH_OIDC_0_DISCOVERY_URL: "https://accounts.google.com/.well-known/openid-configuration",
      RISU_AUTH_OIDC_0_CLIENT_ID: "id",
      RISU_AUTH_OIDC_0_CLIENT_SECRET: "secret",
      RISU_AUTH_OIDC_0_SCOPES: "openid email",
      RISU_AUTH_OIDC_0_ALLOW_SIGN_UP: "true",
      RISU_AUTH_OIDC_0_TRUST_EMAIL: "true",
    });
    expect(config.auth.oidc).toHaveLength(1);
    expect(config.auth.oidc[0]).toMatchObject({ id: "google", scopes: ["openid", "email"], allow_sign_up: true, trust_email: true });
  });

  it("lets numbered variables override fields of the provider at that index", () => {
    writeYaml(provider);
    const path = join(dir, "client_secret");
    writeFileSync(path, "from-file\n");
    const [first] = loadConfig({ ...minimal(), RISU_AUTH_OIDC_0_NAME: "SSO", RISU_AUTH_OIDC_0_CLIENT_SECRET_FILE: path }).auth.oidc;
    expect(first).toMatchObject({ id: "authentik", name: "SSO", client_secret: "from-file" });
  });

  it("reports a provider with missing fields", () => {
    expect(problemsOf({ ...minimal(), RISU_AUTH_OIDC_0_ID: "x" })).toContain("auth.oidc");
  });

  it("names the missing provider when the numbering does not start at 0", () => {
    const message = problemsOf({ ...minimal(), RISU_AUTH_OIDC_1_ID: "x" });
    expect(message).toContain("auth.oidc.0.id");
    expect(message).not.toContain("auth.oidc.0: Invalid input: expected object");
  });

  it("reports an oidc entry in the file that is not a list", () => {
    writeYaml("auth:\n  oidc: authentik\n");
    expect(problemsOf({ ...minimal(), RISU_AUTH_OIDC_0_ID: "x" })).toContain("auth.oidc: must be a list of providers");
  });

  it("reports a provider id that cannot be part of a URL and duplicate ids", () => {
    expect(problemsOf({ ...minimal(), ...oidcEnv(0, "my provider") })).toContain("auth.oidc.0.id");
    expect(problemsOf({ ...minimal(), ...oidcEnv(0, "sso"), ...oidcEnv(1, "sso") })).toContain("provider ids must be unique");
  });

  it("reports a trusted proxy that is neither an IP nor a range", () => {
    expect(problemsOf({ ...minimal(), RISU_SERVER_TRUSTED_PROXIES: "10.0.0.0/8 proxy.local" })).toContain("server.trusted_proxies.1");
  });

  it("reports an unknown provider setting", () => {
    expect(problemsOf({ ...minimal(), RISU_AUTH_OIDC_0_COLOUR: "red" })).toContain("RISU_AUTH_OIDC_0_COLOUR: unknown OIDC setting");
  });
});
