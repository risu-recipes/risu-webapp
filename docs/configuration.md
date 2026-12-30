# Configuration reference

Every setting the server reads, with its environment variable and default.

## How configuration works

- **Config file:** `/data/config.yaml` (YAML). Optional; when it is missing the app starts with defaults.
- **Environment variables:** every key can also be set as an environment variable, which wins over
  the file. Name: `RISU_` + the key path in capitals, with `_` between levels
  (`server.public_url` → `RISU_SERVER_PUBLIC_URL`).
- **Another config file:** `RISU_CONFIG_FILE` points to a YAML file somewhere else, used instead of
  `<data_dir>/config.yaml`. That file must exist: when it is missing, the app does not start.
- **Secrets from files:** any variable can be given as `<NAME>_FILE` pointing to a file (Docker
  secrets), e.g. `RISU_AUTH_SECRET_FILE=/run/secrets/auth_secret`.
- **Validation:** the file is checked with a zod schema at startup. Unknown keys or wrong values stop the app with a
  clear message naming the key. So does an `auth.initial_admin` that cannot be created. With `restart: unless-stopped`
  Docker then restarts the container over and over; `docker logs <container>` shows why (without Docker:
  `journalctl -u risu`).
- **Mistyped variables:** a `RISU_` variable that matches no setting stops the app too, so you never think a switch is
  off while it is on. The variables Kubernetes gives a pod for a service called `risu` (`RISU_SERVICE_HOST`,
  `RISU_PORT_80_TCP` and the like) are ignored. Do not name a service `risu-server`, though: its `RISU_SERVER_PORT`
  would be read as the port setting (or set `enableServiceLinks: false`).
- **What does not belong here:** settings an admin changes while the app runs (registration mode,
  public visibility, categories, labels) are stored in the database and edited in the admin
  screens. The config file only holds things needed to start the server or that must not be
  changeable from the browser.

## Server

| Key | Env | Default | Description |
|---|---|---|---|
| `server.port` | `RISU_SERVER_PORT` | `3000` | Port the server listens on inside the container |
| `server.host` | `RISU_SERVER_HOST` | `0.0.0.0` | Address to bind to |
| `server.public_url` | `RISU_SERVER_PUBLIC_URL` | - **required** | Full URL users open, e.g. `https://recipes.example.com`. Used for login callbacks, links in emails, invite and reset links, cookies. The app runs at the root of its own (sub)domain; sub-paths are not supported |
| `server.web_dir` | `RISU_SERVER_WEB_DIR` | empty | Folder with the built web app. When set, the server serves it (with `index.html` for app routes); the Docker image sets it to `/app/web`. Leave empty in development, where Vite serves the web app |
| `server.trusted_proxies` | `RISU_SERVER_TRUSTED_PROXIES` | empty | IPs or CIDR ranges (IPv4 and IPv6) of reverse proxies whose `X-Forwarded-For` is trusted. Needed for correct rate limiting behind a proxy. The header is only believed when the direct connection comes from one of these, so list the addresses of your proxy, not a broad range that also covers clients. Without this setting the connection's own address is used, so all visitors share one limit and a busy server answers its public pages with `429`. The first request with `X-Forwarded-For` then logs a warning |
| `server.timezone` | `TZ` | `UTC` | Time zone for dates, as an IANA name such as `Europe/Berlin` (standard Docker variable). `RISU_SERVER_TIMEZONE` works too and wins over `TZ`. A `TZ` that is not an IANA name, such as the POSIX rule `UTC0`, is ignored with a warning in the log, and the value from `config.yaml` or `UTC` is used |
| `server.max_live_connections` | `RISU_SERVER_MAX_LIVE_CONNECTIONS` | `1000` | Maximum number of open live update streams (`/api/v1/live`) for all users together (1 to 100000). Each user can have 20 open at a time, whatever this says; a 21st ends their oldest. Over the server limit a new stream gets `503` and the app retries |
| `server.log_level` | `RISU_SERVER_LOG_LEVEL` | `info` | `debug`, `info`, `warn` or `error`. Entries below the level are neither printed nor kept for the admin logs page. `debug` adds one line per request (method, route pattern, status, duration), except the health check and the logs page refreshing itself |
| `server.log_format` | `RISU_SERVER_LOG_FORMAT` | `text` | `text` prints one readable line per entry (`2026-12-18T09:30:00.000Z INFO  auth Signed in userId=… username=ann`); `json` prints one JSON object per line for log collectors |
| `server.log_keep_days` | `RISU_SERVER_LOG_KEEP_DAYS` | `14` | How many days of log entries the database keeps for the admin logs page (1 to 365) |
| `server.log_keep_entries` | `RISU_SERVER_LOG_KEEP_ENTRIES` | `10000` | Maximum number of log entries the database keeps; older ones are removed first. `0` keeps none (the console still gets every entry) |

### Logs

The server writes one line per entry to the console: `debug` and `info` to stdout, `warn` and `error` to stderr
(`docker logs` shows both). Each entry has a level, an area (`startup`, `http`, `auth`, `admin`, `backups`, `webhooks`,
`meal_plan`, `email`, `mcp`, `live`, `config`, `imports`), a message and details. What it logs:

- start-up, the migrations applied and the address it listens on, and the shutdown
- sign-ins (user id, username and how: password, two-factor or the provider), sign-ups, sign-outs, wrong passwords and
  2FA codes, refused sign-ins of suspended accounts, and password lockouts, with the client address
- every change an admin makes (the route or MCP tool, the admin's user id, the id it acted on), and backup downloads
- backups made, restored, deleted and failed, the pre-migration copies, and changed backup settings
- webhook deliveries: success or failure, the HTTP status, the error, the attempt, the receiver's host; never the payload
- the hourly meal plan fill (how many plans were filled, and failures)
- MCP connections over OAuth: a client registered, access allowed, denied, changed or ended (and why: disconnected, ended,
  revoked by the app, password changed, logged out everywhere, suspended), and refused refresh tokens of a real connection.
  Invalid or expired tokens anyone can send are logged at `debug` only
- imports from a file: finished (the format, how many recipes and pictures, how long it took), failed, or interrupted
  by a restart
- failed mails (a short reason only), and any unhandled error with its stack

Passwords, tokens, secrets, API keys, cookies, authorization headers, email addresses, mail bodies and recipe content are
never logged: any detail whose name looks like one of these is replaced with `[redacted]` before it is printed or stored.

Entries at or above `server.log_level` are also kept in the database for the admin logs page (Admin > Logs,
`GET /api/v1/admin/logs`), at most `server.log_keep_entries` entries and `server.log_keep_days` days. Older entries are
removed while new ones are written (checked every 100 entries and at least every 10 minutes).

## Storage

| Key | Env | Default | Description |
|---|---|---|---|
| `storage.data_dir` | `RISU_STORAGE_DATA_DIR` | `/data` | Folder for the database, images and backups |
| `storage.database_file` | `RISU_STORAGE_DATABASE_FILE` | `<data_dir>/risu.db` | SQLite file |
| `storage.images_dir` | `RISU_STORAGE_IMAGES_DIR` | `<data_dir>/images` | Uploaded photos and thumbnails |
| `storage.max_upload_mb` | `RISU_STORAGE_MAX_UPLOAD_MB` | `10` | Largest accepted upload before compression |
| `storage.max_import_mb` | `RISU_STORAGE_MAX_IMPORT_MB` | `500` | Largest file for Import from a file (Settings, Export & import): a whole export with its pictures. Only that route takes bodies this large; the file is streamed to a temporary file in `<data_dir>/imports` and deleted after the import (or an hour after it was uploaded). A reverse proxy has its own limit, which must be at least as high: nginx's `client_max_body_size` is 1 MB unless set, and Cloudflare refuses requests over 100 MB on its free and pro plans |
| `storage.backups.keep` | `RISU_STORAGE_BACKUPS_KEEP` | `5` | How many database copies from before an update to keep (0 to 100, `0` makes none); older ones are deleted once an update worked |
| `storage.backups.scheduled` | `RISU_STORAGE_BACKUPS_SCHEDULED` | `true` | Make a database copy (`scheduled-<time>_<version>.db`) every day at 03:00 in `server.timezone` |
| `storage.backups.scheduled_keep` | `RISU_STORAGE_BACKUPS_SCHEDULED_KEEP` | `7` | How many scheduled copies to keep (1 to 365); older ones are deleted after each new one. Other backups are not counted and never touched by this |

The three `storage.backups.*` keys apply until an admin changes a backup setting in Admin > Backups, where the schedule
can also be every few hours, weekly or monthly. From then on the settings in the app count and these keys do nothing.
Whether a scheduled backup is due is checked at startup and every minute. The first one is made at once, and one that
was missed while the server was off is made when it starts.

The last 200 MB of the disk (5% of a disk smaller than 4 GB) are kept free for the database, since nobody can sign in
when nothing can be written. With less free space than that, the scheduled backup is skipped with a warning in the log
and tried again after an hour. Manual backups, restores and uploading files to import are refused.

Keep the data folder and every backup as private as the server itself. Besides accounts and recipes, the database
holds the address of every share link that still works (so its maker can copy it again), and such an address opens
its recipe without signing in. Restoring an older backup brings back links, API keys and passwords that were revoked or
changed since it was made.

Planned for later (S3 option): `storage.driver` (`disk` / `s3`), `storage.s3.endpoint`, `bucket`, `region`,
`access_key_id`, `secret_access_key`.

## Auth

| Key | Env | Default | Description |
|---|---|---|---|
| `auth.secret` | `RISU_AUTH_SECRET` | generated | At least 32 random characters; signs sessions. If unset, a random secret is generated on first start and saved as `/data/secret`. Changing it signs everyone out and makes existing calendar feed links unreadable: they stop working and show as off until a new link is created. The key of the AI provider has to be entered again too |
| `auth.session_days` | `RISU_AUTH_SESSION_DAYS` | `30` | How long a login lasts without being used. Each day the app is used moves the end, so people who use it at least once in that time stay signed in |
| `auth.password_login` | `RISU_AUTH_PASSWORD_LOGIN` | `true` | Allow email + password login. Turn off for SSO-only instances (see the note on existing accounts below) |
| `auth.initial_admin.email` | `RISU_AUTH_INITIAL_ADMIN_EMAIL` | empty | Creates the first admin on first start instead of the setup page |
| `auth.initial_admin.password` | `RISU_AUTH_INITIAL_ADMIN_PASSWORD` | empty | Password for that admin, 8 to 128 characters (use `_FILE`) |
| `auth.rate_limit.enabled` | `RISU_AUTH_RATE_LIMIT_ENABLED` | `true` | Turns the rate limits on or off (see "Rate limits" below). Does not turn off the password lockout, which is always on |
| `auth.rate_limit.api_key_per_minute` | `RISU_AUTH_RATE_LIMIT_API_KEY_PER_MINUTE` | `120` | Requests per minute for each API key (REST and MCP). A whole number from 1 to 10000. Raise it for scripts or assistants that make many calls |
| `auth.rate_limit.uploads_per_10_minutes` | `RISU_AUTH_RATE_LIMIT_UPLOADS_PER_10_MINUTES` | `30` | Photo uploads per user within 10 minutes, counted over recipe covers, step pictures and avatars. A whole number from 1 to 1000 |

### Rate limits

With `auth.rate_limit.enabled` on, Risu limits the following.

Per client address:

- sign-in: 10 per minute
- sign-up: 5 per minute
- 2FA codes: 10 per minute
- password reset requests: 5 per 15 minutes (and 3 reset mails per email address per hour)
- the setup route, invite checks and API keys that do not exist: 20 per minute
- public content, for visitors only: 120 requests per minute over Discover, recipes, collections and profiles together,
  pictures not counted (a page takes about 4)

Other limits:

- photo uploads, per user (`auth.rate_limit.uploads_per_10_minutes`)
- requests, per API key (`auth.rate_limit.api_key_per_minute`)
- household invites: 20 per day, for each household and each person who invites

Only the photo upload and API key limits can be changed; every other limit is fixed. Over a limit the answer is `429`
with a `Retry-After` header (seconds until the limit's window ends). Counters live in the database.

**The password lockout is always on**, whatever `auth.rate_limit.enabled` says. 10 wrong passwords for one email
address within 15 minutes pause password checks for that address for 15 minutes (`429` with code `PASSWORD_LOCKED`,
even with the right password). This counts every password check, from any client address: sign-in, changing password or
email, unlinking a provider, 2FA settings and deleting the account. A password reset (or `reset-admin`) lifts the lock.
It protects accounts against guessing rather than the server against load, so turning the rate limits off (for example
behind a proxy that limits on its own) does not open accounts to unlimited guesses.

**Lockout and sign-up notes.** The lockout is per email address, not per client address, so someone who knows an address
can keep it locked by typing wrong passwords. The owner gets out with a password reset link, which lifts the lock.
Sign-up answers differently for an email that already has an account (`422`) than for a new one, so a person who can
sign up can find out which addresses are registered, at most 5 tries per minute per address. Both are accepted
trade-offs: closing the second needs email verification (SMTP), and per-address counting would make guessing from many
addresses easier.

### Security headers

The web app is served with a Content-Security-Policy:

- scripts only from the app itself, plus the small inline theme script of `index.html` (allowed by its hash, computed
  when the server starts)
- requests only to the app's own origin
- pictures and fonts from the app itself (and `data:` or `blob:` pictures, and ingredient pictures from
  `www.themealdb.com`)
- no plugins and no framing
- `base-uri` and `form-action` limited to the app

Inline styles stay allowed because the UI library sets them at run time. `Strict-Transport-Security` (one year) is sent
on every answer only when `server.public_url` is `https://` or the request itself came in over https. It is never sent
on a plain-http instance, so a home server on `http://` is not locked out of its address. If you put the app behind
another proxy that adds its own policy, the browser applies both and the stricter one wins.

### Requests to other sites

A browser that shows the app contacts one other site by itself: the small ingredient pictures come from
`www.themealdb.com`. It is asked only for foods on the food list, by the food's picture name or else its English name
(such as `onion`), never for what somebody typed. An ingredient without a food shows an icon. The request does not name
your server's address, but TheMealDB sees the network address of the browser, as every website does. The server neither
fetches nor keeps these pictures. To stop the requests, block the host in your network or drop it from the policy with a
stricter one in your proxy. The ingredients then show an icon.

If an admin adds a [recipe source](recipe-sources.md), the server asks it for its recipes once a day, and for a picture
when somebody looks at one. Browsers never contact a source.

### OIDC providers (list)

Configured in the file as a list. As environment variables, one numbered set per provider
(`RISU_AUTH_OIDC_0_ID`, `RISU_AUTH_OIDC_0_NAME`, …).

| Key | Default | Description |
|---|---|---|
| `id` | - required | Short id (letters, digits, `-`, `_`; unique) used in the callback URL: `<public_url>/api/auth/callback/<id>`. Register exactly that redirect URI with the provider |
| `name` | - required | Button text, e.g. "Authentik" |
| `discovery_url` | - required | The provider's `.well-known/openid-configuration` URL |
| `client_id` | - required | |
| `client_secret` | - required | Use `_FILE` |
| `scopes` | `openid email profile` | |
| `allow_sign_up` | `false` | Create accounts for unknown users who log in through this provider, whatever the instance's registration mode. When `false`, the registration mode decides: `open` lets them in, `invite` needs an invite, `closed` refuses |
| `trust_email` | `false` | Link a login through this provider to an existing account with the same email (the account's email must be verified, and the provider must send `email_verified: true`). Only turn it on for a provider that checks its users' email addresses: anyone who can get an account with your email there can then sign in as you. When `false`, people link the provider themselves while signed in (account page) |
| `admin_group` | empty | Optional: users whose `groups` claim contains this name become admin at every login, and lose admin when they are not in it any more (the last admin is never demoted). Add `groups` to `scopes` if the provider needs it; a login without a `groups` claim changes nothing. When unset, roles are only managed in the app |
| `icon` | empty | Optional icon for the button |

How logins through a provider behave:

- The web app starts a login with `POST /api/auth/sign-in/social` (`{ "provider": "<id>", "callbackURL": ... }`) and sends the
  browser to the returned `url`. To sign up with an invite, send the invite token in the `x-invite-token` header of that
  request; it is carried through the login and used up when the account is created (an invite for an email address only
  fits that address).
- With `trust_email: true`, a person already known by email is linked to their account and signed in, if the account's
  email is verified and the provider says it verified the address (`email_verified` claim `true`). Otherwise the login
  is refused, and those users link the provider while signed in (account page) instead. The same happens with the
  default `trust_email: false`, and for accounts created with a password on an instance without SMTP, which are not
  verified.
- 2FA is not asked for after an OIDC login: the provider is trusted to handle it.
- SSO-only (`auth.password_login: false`) with existing password accounts: those people can only come in through a provider
  that has `trust_email: true`, and only when their account's email is verified. Without SMTP nobody verified it, so an admin
  marks it verified first (user list, "mark email as confirmed", or `POST /api/v1/admin/users/<id>/verify-email`).
- With `auth.password_login: false` there is no setup page: the first OIDC login on an empty instance creates the admin,
  whatever the registration mode and `allow_sign_up`. With password login on, the first account has to come from the setup page.

## Email (optional)

Without `email.smtp.host`, no email is sent:

- invite and reset links are shown to the admin to copy,
- the login page has no "forgot password" link (the public instance info says `emailEnabled: false`),
- household managers invite with a link only (an invite by email answers `409 email_not_configured`, since nobody's
  address is confirmed without mail).

With it, the app sends:

- invite emails (when the admin enters an address; the link is still shown to copy),
- password reset emails for "forgot password" (at most 3 per address per hour; the link works for 1 hour). Only accounts
  that already have a password get one; an account that signs in through a provider only gets the same answer as an
  unknown address and adds a password from the account page instead,
- password reset emails for a link an admin makes for a user: the admin only sees that it was sent, never the link
  (without SMTP the admin gets the link to pass on; it also works for accounts without a password),
- a confirmation email when someone changes their email address, and a verification email on sign-up.

Emails are written in the recipient's language, or the instance default language. The admin settings page
shows the SMTP host and sender (never the credentials) and can send a test email to the admin. A failed
delivery is logged with a short reason (e.g. `ECONNREFUSED`, `EAUTH`) and never includes the credentials.
Without SMTP, an account whose email is not verified changes its address directly.

| Key | Env | Default | Description |
|---|---|---|---|
| `email.smtp.host` | `RISU_EMAIL_SMTP_HOST` | empty | Turns email on |
| `email.smtp.port` | `RISU_EMAIL_SMTP_PORT` | `587` | |
| `email.smtp.security` | `RISU_EMAIL_SMTP_SECURITY` | `starttls` | `starttls`, `tls` or `none` |
| `email.smtp.username` | `RISU_EMAIL_SMTP_USERNAME` | empty | |
| `email.smtp.password` | `RISU_EMAIL_SMTP_PASSWORD` | empty | Use `_FILE` |
| `email.from` | `RISU_EMAIL_FROM` | - required with SMTP | e.g. `Recipes <recipes@example.com>` |

## Instance defaults

Initial values only: written to the database on first start, then changed in the admin
screens.

| Key | Env | Default | Description |
|---|---|---|---|
| `defaults.instance_name` | `RISU_DEFAULTS_INSTANCE_NAME` | `Risu` | Name shown in the header and emails |
| `defaults.language` | `RISU_DEFAULTS_LANGUAGE` | `en` | Language for new users and logged-out visitors, and of the default categories and labels a fresh instance starts with: `en` (English) or `de` (German); other values are a configuration error. Changing the language later renames the defaults nobody renamed |
| `defaults.registration` | `RISU_DEFAULTS_REGISTRATION` | `invite` | `open`, `invite` or `closed` |
| `defaults.public_content` | `RISU_DEFAULTS_PUBLIC_CONTENT` | `false` | Logged-out visitors see public recipes, profiles and collections |

## Integrations

| Key | Env | Default | Description |
|---|---|---|---|
| `api.enabled` | `RISU_API_ENABLED` | `true` | Personal API keys. MCP needs this on too. Off refuses every key with 401 and key management answers 404; the REST API the web app uses stays on |
| `api.docs_enabled` | `RISU_API_DOCS_ENABLED` | `true` | The OpenAPI document (`/api/v1/openapi.json`) and the docs page (`/api/docs`); see [API](api.md). Off answers 404 |
| `mcp.enabled` | `RISU_MCP_ENABLED` | `true` | MCP endpoint (404 when off) and connecting AIs over OAuth (registration, authorization and tokens are refused when off, or when `api.enabled` is off) |
| `recipes.import_allow_private_targets` | `RISU_RECIPES_IMPORT_ALLOW_PRIVATE_TARGETS` | `false` | Let "add a recipe from a website link" (and the MCP tool `import_recipe_from_url`) read pages on the local network or this machine, for example a recipe site you host yourself. Off (the default) refuses them with `blocked_target`. Turn it on only if you trust every account on the instance with your network: any user can import a link, and the page's recipe, or the error, shows whether something answers. The same address rules as for webhooks apply. Link-local and cloud metadata addresses, multicast and other reserved ranges are always blocked. A name is resolved right before connecting, and the connection goes to the address that passed the check, which catches DNS rebinding and redirects to internal addresses. Pages are fetched with a 10 second timeout, at most 3 MB, at most 4 redirects, and pictures at most 10 MB. Unlike webhooks, plain `http://` links to public sites work |
| `webhooks.enabled` | `RISU_WEBHOOKS_ENABLED` | `true` | Outgoing webhooks (`/api/v1/webhooks` answers 404 when off) |
| `webhooks.allow_private_targets` | `RISU_WEBHOOKS_ALLOW_PRIVATE_TARGETS` | `false` | Allow webhooks to the local network (private, loopback and CGNAT addresses, e.g. Home Assistant on the LAN). Off (the default) blocks them. Turn it on only if you trust every account on the instance with your network, since any user can create webhooks. Link-local and other cloud metadata addresses (also `100.100.100.200` and `fd00:ec2::254`), multicast, other reserved ranges and IPv6 forms that carry an IPv4 address (IPv4-compatible, NAT64, 6to4, Teredo) are always blocked. Host names are resolved right before every delivery and the connection goes to the address that passed the check (the request keeps the host name for `Host` and TLS), so a name that switches to an inward address in between (DNS rebinding) is caught too. Plain `http://` only works for local targets; addresses on the internet need `https://` |
| `webhooks.timeout_seconds` | `RISU_WEBHOOKS_TIMEOUT_SECONDS` | `10` | How long to wait for a receiver; see [webhooks](webhooks.md) |
| `communities.enabled` | `RISU_COMMUNITIES_ENABLED` | `true` | Sharing public recipes with other servers; see [communities](communities.md). Nothing is shared and no server is asked until an admin creates or joins a community. Off hides the pages and answers 404, also to other servers; the communities stay in the database |
| `communities.allow_insecure_targets` | `RISU_COMMUNITIES_ALLOW_INSECURE_TARGETS` | `false` | Allow servers in a community with a plain `http://` address or one on the local network, for example two servers at home. Off (the default) allows only `https://` on the internet. Over `http://` anyone on the network path can read the recipes (the member list and all requests stay signed). Link-local and cloud metadata addresses and other reserved ranges are always blocked, as for webhooks |
| `communities.timeout_seconds` | `RISU_COMMUNITIES_TIMEOUT_SECONDS` | `10` | How long to wait for another server |
| `sources.allow_insecure_targets` | `RISU_SOURCES_ALLOW_INSECURE_TARGETS` | `false` | Allow [recipe sources](recipe-sources.md) with a plain `http://` address or one on the local network. Off (the default) allows only `https://` on the internet. Over `http://` anyone on the network path can read the API key and change the recipes. Only admins add sources. Link-local and cloud metadata addresses and other reserved ranges are always blocked, as for webhooks |
| `sources.timeout_seconds` | `RISU_SOURCES_TIMEOUT_SECONDS` | `20` | How long each answer of a recipe source may take |

## Demo mode

A public demo: the whole app can be used, but nothing is saved.

| Key | Env | Default | Description |
|---|---|---|---|
| `demo.enabled` | `RISU_DEMO_ENABLED` | `false` | Refuses every change with `409` (code `demo_read_only`), for everyone, admins included. Signing in and out and reading still work, except the data export |
| `demo.email` | `RISU_DEMO_EMAIL` | - required with `demo.enabled` | Email address of the demo account |
| `demo.password` | `RISU_DEMO_PASSWORD` | - required with `demo.enabled` | Its password, 8 to 128 characters (use `_FILE`) |

The login is public: the login page starts filled in with it, and `/api/v1/instance` gives it to anyone who asks. Never
use a password you use elsewhere.

Prepare the account before you turn the mode on, as nothing can be changed afterwards. It must exist by then, and it
should not be an admin. Leave it without API keys, calendar feed, share links, webhooks and connected apps, since every
visitor can see them.

While the mode is on, the admin area is not available, live updates are off, the demo account is not locked after wrong
passwords, and the list of signed-in devices holds only the visitor's own. Sign-in through a provider does not work.

## Without Docker

An install with the script for Proxmox or Debian (see [self-hosting.md](self-hosting.md#proxmox-and-debian)) reads
`/var/lib/risu/config.yaml`; that folder is its data folder. The systemd service runs as the user `risu` and sets
`server.web_dir` and `storage.data_dir` itself.

## Container

| Env | Default | Description |
|---|---|---|
| (fixed) | uid/gid `1000` | The app runs as user and group 1000. A mounted `/data` folder must be writable by them (`chown -R 1000:1000 ./data`); `PUID`/`PGID` are not supported |
