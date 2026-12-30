# Security policy

## Supported versions

Only the latest release receives security fixes. Please update before reporting, and say which version you run
(Admin overview, or `GET /api/v1/health`).

## Reporting a vulnerability

Please do not open a public issue. Report it privately through GitHub:
**Security > Report a vulnerability** on the repository page (private vulnerability reporting).
If that is not available, email info@kiwwi.net.

Include what you found, how to reproduce it, and the impact you expect. You will get an answer within a few days.
We will work on a fix with you and credit you in the changelog if you like.

## Scope

In scope: this repository's API, web app and Docker image, for example authentication and sessions, permission
checks on recipes and images, injection, and leaks of other users' private data.

Because you host this software yourself, some things are your responsibility and do not count as vulnerabilities in the
project:

- Keep the host, Docker and the image up to date, and serve the app over HTTPS through a reverse proxy.
- Set `RISU_SERVER_TRUSTED_PROXIES` to your proxy only, so client addresses and rate limits can be trusted.
- Finish the setup (or set the initial admin) before the instance is reachable from the internet: on a fresh
  instance the first person to open it creates the admin account.
- Protect `/data`: it holds the database, pictures, backups and the session secret. Backups are not encrypted
  and contain everyone's data, including private recipes.
- Admins can manage accounts, download backups and read the database file on the host. They cannot open other users'
  private recipes in the app. Choose admins accordingly.
- Do not put the database on a network share (see [self-hosting.md](docs/self-hosting.md#do-not-put-the-database-on-a-network-share)).
- Webhooks cannot reach local addresses unless you turn on `webhooks.allow_private_targets` (off by default). Every
  user can create webhooks, not only admins. While the setting is on, any account on your instance can make the server
  send requests into your local network (a router, a NAS, Home Assistant) and see from the delivery log whether
  something answers. Turn it on only if you trust every user on the instance with your internal network, and never on an
  instance with open registration.
- Adding a recipe from a website link makes the server fetch that page (and its picture). Addresses on the local
  network or this machine are refused unless you turn on `recipes.import_allow_private_targets` (off by default). The
  rules are the same as for webhooks: cloud metadata addresses are never allowed, DNS rebinding and redirects to
  internal addresses are caught, and time and size are limited. Imports are also limited to 10 per minute per user.
  Every user can import, so only turn the setting on if you trust every account with your internal network.
- An admin can connect the instance with others in a [community](docs/communities.md). From then on, the admins and users
  of those servers can read the public recipes here, with the display name of who made them, even if visitors cannot.
  Private and household recipes never leave the server.
  - Requests between servers are signed, and only servers in the member list are answered.
  - The server calls only the addresses in that list, over https. While somebody is joining, it also calls those of the
    invite link and of the new server.
  - Answers are signed too, so a wrong address in a list leads nowhere.
  - `communities.allow_insecure_targets` (off by default) also allows plain http and the local network. Turn it on only
    if you trust every server in your communities with your internal network.
- An admin can add [recipe sources](docs/recipe-sources.md), whose recipes the server reads once a day. The same address
  rules apply, with a switch of their own (`sources.allow_insecure_targets`, off by default). Answers are limited in time
  and size, and an API key is stored encrypted and sent only to the site it was entered for. What people type is never
  sent to a source.
  - The admin server of a community decides who joins, so only join communities whose admin you trust, or turn the
    feature off with `communities.enabled`.
- Known and accepted: the password lockout is per email address, so someone who knows an address can lock password
  sign-in for it for 15 minutes (a reset link lifts the lock). Sign-up also shows whether an email already has an
  account. See [docs/configuration.md](docs/configuration.md) for details. HSTS is only sent when the instance's public
  URL is `https://`.
- Weak passwords, open registration on a public instance, and third-party OIDC providers are your configuration choices.

No telemetry is sent from your instance, so we cannot see your deployments; fixes reach you only through new releases.
