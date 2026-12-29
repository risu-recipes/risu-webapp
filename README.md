# Risu

A self-hosted recipe app for you, your household and your friends. The API, web app and SQLite database run together
in one Docker or Proxmox container, and all your data stays on your own server.

## Features

- Recipes with ingredients, steps, a cover picture and one picture per step
- Cook mode with step timers, and unit conversion (original, metric, imperial)
- Public, household or private visibility for each recipe
- Import from a recipe website, another app (Mealie, Tandoor, Paprika, Nextcloud Cookbook) or a file
- Export of everything you own
- "What can I cook?" finds recipes for the foods you have at home, or recipes similar to ones you know
- About 1000 built-in foods that ingredients link to, with an estimate of the nutrition per serving
- Households that share a shopping list, a meal plan and their "cooked it" history
- Shopping list with merged ingredients, servings and undo, updated live on every open device
- Meal plan with a calendar feed
- Discover: search and browse public recipes, save them or make editable copies, and rate them
- Collections and share links for private recipes
- Communities: your server and your friends' servers can see each other's public recipes (experimental)
- Accounts with email and password, OIDC sign-in, two-factor codes, invites and registration modes, optional SMTP
- Admin screens for users, invites, reports, foods, categories, labels, instance settings, logs and backups
- Personal API keys with a REST API (`/api/v1`), webhooks and an MCP server
- English and German; installable as an app (PWA)
- No tracking and no telemetry. The browser contacts one other site, TheMealDB, for pictures of known ingredients
  ([what is sent to it](docs/configuration.md#requests-to-other-sites))
- In the app, admins see counts, not other people's private recipes. Backups, which admins can download, do hold all
  data (see [SECURITY.md](SECURITY.md))

The app needs Chrome or Edge 111, Firefox 128 or Safari 16.4 (iOS 16.4), or newer.

Details: [how it works](docs/how-it-works.md), [configuration](docs/configuration.md), [API](docs/api.md),
[MCP server](docs/mcp.md), [communities](docs/communities.md), [webhooks](docs/webhooks.md), [data export and backups](docs/data-export.md).

## Quick start

You need Docker with the compose plugin and a (sub)domain that points to your server. The app runs at the root
of its own domain; sub-paths are not supported.

To install on Proxmox or without Docker, see [Proxmox and Debian](#proxmox-and-debian).

To try it at home without a domain, this writes a `compose.yaml` into `~/risu` and starts Risu at the address of the
machine on port 3000. Run it again to update:

```sh
curl -fsSL https://raw.githubusercontent.com/risu-recipes/risu-webapp/main/packaging/docker.sh | sh
```

Options go after `sh -s --`, for example `sh -s -- --port 8080 --public-url https://recipes.example.com` (`--help` lists
them all). To set it up yourself, behind a reverse proxy:

1. Save this as `compose.yaml` (also in this repository as [compose.example.yaml](compose.example.yaml)):

   ```yaml
   services:
     risu:
       image: ghcr.io/risu-recipes/risu-webapp:latest   # or pin a version, e.g. :1.0.0
       restart: unless-stopped
       ports:
         - "127.0.0.1:3000:3000"   # reachable only from this host, where your reverse proxy runs
       volumes:
         - risu-data:/data
       environment:
         RISU_SERVER_PUBLIC_URL: https://recipes.example.com
         # The proxy on the host arrives from the gateway of the network below; without this, rate limits count all visitors as one
         RISU_SERVER_TRUSTED_PROXIES: 172.30.0.1
         # Secrets can come from files (Docker secrets): any variable also works as <NAME>_FILE
         # RISU_AUTH_SECRET_FILE: /run/secrets/auth_secret

   networks:
     default:
       ipam:
         config:
           - subnet: 172.30.0.0/24   # any free private range; the gateway is its first address

   volumes:
     risu-data:
   ```

2. Start it: `docker compose up -d`.
3. Open the URL. On a fresh instance the setup page asks for the first account, which becomes the admin.
   (You can also set `RISU_AUTH_INITIAL_ADMIN_EMAIL` and `RISU_AUTH_INITIAL_ADMIN_PASSWORD_FILE` to create the admin
   on first start.)
   Whoever opens a fresh instance first becomes the admin, so set the initial admin or finish the setup before the
   domain is reachable from the internet.
4. In Admin > Instance settings, choose the registration mode (open, invite only, closed) and whether visitors may see
   public recipes. Invite people from Admin > Invites. Without SMTP, the app shows you the invite link to send yourself.

All persistent data is in the `/data` volume: the database, uploaded pictures, backups and the generated session secret.
The container runs as uid 1000, so a bind-mounted `/data` folder must be writable by that user.

Only one Risu server may run on a data folder. A second one stops at startup and says so in its log. When you update,
the old container therefore has to stop before the new one starts. `docker compose up -d` does that. In Kubernetes, use
`strategy: Recreate`.

### Proxmox and Debian

On a **Proxmox VE** host, this creates a Debian 13 container (2 cores, 1 GB of memory, 8 GB of disk) and installs Risu in it.
Run it in the shell of the host:

```sh
bash -c "$(curl -fsSL https://raw.githubusercontent.com/risu-recipes/risu-webapp/main/packaging/proxmox.sh)"
```

To pass options, add them after a placeholder for the script's name (`risu` here). This example sets a fixed address and
your own domain (`--help` lists all options):

```sh
bash -c "$(curl -fsSL https://raw.githubusercontent.com/risu-recipes/risu-webapp/main/packaging/proxmox.sh)" risu \
  --ip 192.168.1.50/24 --gateway 192.168.1.1 --public-url https://recipes.example.com
```

On a **Debian or Ubuntu** machine with systemd (amd64 or arm64), this installs Risu as a service. Run it as root:

```sh
bash -c "$(curl -fsSL https://raw.githubusercontent.com/risu-recipes/risu-webapp/main/packaging/install.sh)"
```

You do not need to install anything else, as the downloaded archive includes Bun. The program is in `/opt/risu`. The data
and settings (`config.yaml`) are in `/var/lib/risu`, so read `/data` on this page as that folder.

| | |
|---|---|
| Update | On Proxmox, run `update` in the container to update Debian and Risu (from the host: `pct exec <id> -- update`). Elsewhere, run `risu update`, or `risu update --system` to update the system packages too |
| Settings | Edit `/var/lib/risu/config.yaml`, then run `systemctl restart risu`. Put `RISU_*` settings there as keys, not in the service, or the `risu` command does not see them |
| Logs | `journalctl -u risu` |
| Locked out | `risu reset-admin`, with the same options as [below](#locked-out) |

Without `--public-url` the app is at `http://<address of the machine>:3000`, and signing in works only at that address.
Give the machine a fixed address, or update `server.public_url` when the address changes. For use outside your home
network, put a [reverse proxy](#reverse-proxy) with https in front and list its address in `server.trusted_proxies`.

### Important settings

Every setting is both a `config.yaml` key and a `RISU_*` environment variable. The full list is in
[docs/configuration.md](docs/configuration.md).

| Variable | Default | What it does |
|---|---|---|
| `RISU_SERVER_PUBLIC_URL` | required | The URL people open; used for sign-in callbacks, cookies and links in emails |
| `RISU_SERVER_TRUSTED_PROXIES` | empty | IPs of your reverse proxy, so rate limiting sees the real client address |
| `RISU_AUTH_SECRET` | generated into `/data/secret` | Signs sessions (32+ characters) |
| `RISU_AUTH_INITIAL_ADMIN_EMAIL` | empty | Create the first admin without the setup page |
| `RISU_AUTH_PASSWORD_LOGIN` | `true` | Turn off for SSO-only instances |
| `RISU_EMAIL_SMTP_HOST` | empty | Turns on invite, reset and notification emails |
| `RISU_STORAGE_DATA_DIR` | `/data` | Database, images and backups |
| `RISU_STORAGE_BACKUPS_KEEP` | `5` | Copies from before an update to keep |
| `RISU_STORAGE_BACKUPS_SCHEDULED` | `true` | A scheduled database copy, daily at 03:00; `false` turns it off |
| `RISU_STORAGE_BACKUPS_SCHEDULED_KEEP` | `7` | Scheduled copies to keep |
| `RISU_DEFAULTS_REGISTRATION` | `invite` | Initial registration mode |

### Locked out?

Run the `reset-admin` command inside the running container (add `-i` to `docker exec` to pipe a password in):

```sh
docker exec <container> reset-admin                                  # list the admins
docker exec <container> reset-admin you@example.com                  # new random password (printed once), 2FA off, signed out everywhere, connected AIs disconnected
echo 'a new password' | docker exec -i <container> reset-admin you@example.com --password-stdin
docker exec <container> reset-admin you@example.com --disable-2fa-only
docker exec <container> reset-admin --make-admin you@example.com     # promote an existing account and lift a ban, for when no admin can sign in
```

The command refuses to run while the database needs a migration, so start the app once first. Every change it makes is
recorded in the admin log (the "admin" area on the logs page).

## Reverse proxy

Terminate TLS in a reverse proxy and forward everything to port 3000. Set `RISU_SERVER_PUBLIC_URL` to the public
`https://` URL and list the proxy's address in `RISU_SERVER_TRUSTED_PROXIES`.

Live updates use server-sent events (`/api/v1/live`), so the proxy must not buffer that response and must allow
long-lived requests. Every open tab keeps one such connection. Over plain HTTP a browser allows six per server, so a
seventh tab does not load. With HTTPS and HTTP/2 (the default in Caddy, `http2 on` in nginx) there is no such limit.

The server sends a Content-Security-Policy with the web app and, when `RISU_SERVER_PUBLIC_URL` is `https://`, an HSTS header
(see "Security headers" in [docs/configuration.md](docs/configuration.md)). It never sends HSTS on a plain-http instance.

Publish the port on `127.0.0.1` only (`"127.0.0.1:3000:3000"`, as in the compose file above). With a plain `"3000:3000"`
anyone can reach the app directly on port 3000, bypassing your proxy and TLS. Docker's published ports also get around
host firewalls such as ufw.

Which address should you trust? The app does not see `127.0.0.1`, even when your proxy connects to `127.0.0.1:3000`.
Docker forwards the connection, so it arrives from the gateway of the container's network (for example `172.18.0.1`).
Trusting `127.0.0.1` does nothing, and rate limits then count all visitors as one. Give the network a fixed range so the
gateway stays the same (any free private range works), and trust that gateway, as the compose file above does.

If the proxy runs as a container in the same compose project instead, do not publish port 3000 at all, point the proxy at
`risu:3000` and trust the proxy container's address (give it a fixed `ipv4_address`).

Import from a file (Settings, Export & import) uploads a whole export in one request, up to `storage.max_import_mb`
(500 MB by default). The proxy must let a request of that size through to `/api/v1/me/imports`. Caddy has no limit of its
own, but nginx stops at 1 MB unless you raise it.

Caddy (buffering of event streams is off by default):

```
recipes.example.com {
    reverse_proxy 127.0.0.1:3000 {
        flush_interval -1
    }
}
```

nginx:

```nginx
server {
    listen 443 ssl;
    http2 on;                   # nginx 1.25.1 or newer; before that "listen 443 ssl http2;"
    server_name recipes.example.com;
    # ssl_certificate and ssl_certificate_key here

    client_max_body_size 20m;   # above storage.max_upload_mb

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    # Import from a file uploads a whole export with its pictures
    location = /api/v1/me/imports {
        client_max_body_size 500m;   # at least storage.max_import_mb
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location /api/v1/live {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Connection "";
        proxy_buffering off;
        proxy_cache off;
        proxy_read_timeout 1h;
    }
}
```

## Backups

- **Backup button:** Admin > Backups > "Back up now" writes a consistent copy of the database (`VACUUM INTO`, safe while
  the app runs) to `/data/backups/backup-<time>_<version>.db` and lists it for download. Manual backups stay until you
  delete them. See [docs/data-export.md](docs/data-export.md).
- **Scheduled backups:** every day at 03:00 the app copies the database to `/data/backups/scheduled-<time>_<version>.db`
  and keeps the newest 7. In Admin > Backups you can change the schedule (every few hours, daily, weekly or monthly) and
  how many are kept. Times are in the server's time zone, so set `TZ`. These copies are on the same disk as the database,
  so still copy `backups/` to another machine.
- **Before a migration:** before applying a database migration at startup, the app copies the database to
  `/data/backups/pre-migration-<time>-v<n>_<version>.db`, with the version from before the update. The newest 5 are kept
  (you can change this in Admin > Backups too). A failed update leaves the copies from earlier updates alone.
- **Pictures are not in the database copy.** For a full backup, copy the database backups (`backups/`) plus `images/`,
  for example with `rsync` or your volume snapshot tool. Store copies on another machine.
- **Do not copy `risu.db` while the app runs.** SQLite keeps recent changes in `risu.db-wal` next to it, so a plain file
  copy of a database that is being written can be broken or miss those changes. Copy the files the backup button made,
  or stop the container first (`docker compose stop`) and then copy the whole data folder, including any `risu.db-wal`
  and `risu.db-shm`.
- **Where the files are:** with the named volume from the compose file, the data folder is
  `/var/lib/docker/volumes/<project>_risu-data/_data` on the host (`<project>` is the folder of your `compose.yaml`;
  `docker volume inspect <project>_risu-data` shows the path). Only root can read it there. Without root,
  `docker compose cp risu:/data/backups ./backups` copies the backups out of the running container.
- **Only the app's account can read them:** the server creates its files with mode 0600, so a backup tool on the host
  has to run as root or as uid 1000.
- **Each person can export their own data** as a zip with their pictures in Settings > Export & import.

### Restore

In the app, go to Admin > Backups > ⋯ > "Restore". Risu backs up the current state first, restarts with the backup and
signs everyone out. Connected AIs have to be connected again, and the backup settings stay as they are. Pictures are not
part of the backup, so restore the `images/` folder from your file backup if you need older ones.

If the app does not start, or you are moving to a new server, restore by hand:

1. Stop the container: `docker compose down`.
2. Replace `risu.db` in the data folder (see "Where the files are" above) with the backup file (rename it to
   `risu.db`). Delete `risu.db-wal`, `risu.db-shm` and `risu.db.restore` next to it if they exist (the last one is
   a restored backup waiting for the next start). Restore the `images/` folder from your file backup.
3. The container runs as uid 1000, and files you copy in as root belong to root. Give them back to the app, for example
   `sudo chown -R 1000:1000 /var/lib/docker/volumes/<project>_risu-data/_data`, or it cannot write to them.
4. Start it again: `docker compose up -d`. If the backup is from an older version, pending migrations run at startup.

Without Docker, the steps are the same: run `systemctl stop risu`, replace the files in `/var/lib/risu`, run
`chown -R risu:risu /var/lib/risu`, then `systemctl start risu`.

## Updates

Pull the new image and restart: `docker compose pull && docker compose up -d`. Pin a version tag (`:1.2.3`, `:1.2`) if you
do not want `latest`. Pending database migrations run at startup, after a safety copy (see Backups). Read
[CHANGELOG.md](CHANGELOG.md) before a major update. Images exist for amd64 and arm64. Without Docker, run `risu update`.

**Going back to an older version:** an older image refuses to start on a database that a newer version has migrated, and
its log tells you how to get back. Either run the newer image again, or restore the automatic copy made before the update
(`/data/backups/pre-migration-<time>-v<n>_<version>.db`, where `<version>` is the older version) as
described under Restore (by hand), then start the older image (without Docker: `risu update --version <older version>`
instead of the last step). If you restore the copy, changes made since the update are lost.

## Do not put the database on a network share

SQLite runs in WAL mode, which needs working file locking and shared memory. NFS, SMB/CIFS and similar network
filesystems can corrupt the database. Keep `/data` on a local disk or a local Docker volume. Pictures can be stored
elsewhere, but the database folder cannot.

## Development

You need Node 24, pnpm 9 and Bun 1.5. The repository is a pnpm workspace managed with Turbo:

- `apps/web`: the Vite + React app
- `apps/api`: the Bun + Hono API; in the Docker image it also serves the built web app
- `packages/shared`: code shared between apps (`@risu/shared`), consumed as TypeScript source
- `packages/eslint-config`: the ESLint rules every package uses

```sh
pnpm install
cp apps/api/.env.example apps/api/.env      # set RISU_SERVER_PUBLIC_URL=http://localhost:5173
cp apps/web/.env.example apps/web/.env
pnpm dev                                     # API and web app (Vite forwards /api to the API)
```

| Command | What it does |
|---|---|
| `pnpm build` | Build all packages (web output: `apps/web/dist`) |
| `pnpm test` | Unit and API tests |
| `pnpm lint` | Lint (`pnpm lint:fix` to fix) |
| `pnpm typecheck` | Type-check all packages |
| `pnpm e2e` | Playwright end-to-end tests against the built app (see `apps/web/e2e/README.md`) |

See [CONTRIBUTING.md](CONTRIBUTING.md) and [docs/releasing.md](docs/releasing.md).

## License

[GNU AGPL-3.0](LICENSE). If you run a modified version for others over a network, you must offer them its source.
Security issues: see [SECURITY.md](SECURITY.md).
