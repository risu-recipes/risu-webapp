# Contributing

Thanks for helping. Please open an issue first for anything bigger than a small fix, so we can agree on the direction.

## Setup

Needs Node 24, pnpm 9 and Bun 1.4 (the API runs on Bun).

```sh
pnpm install
cp apps/api/.env.example apps/api/.env      # set RISU_SERVER_PUBLIC_URL=http://localhost:5173
cp apps/web/.env.example apps/web/.env
pnpm dev
```

`.env` files are never committed; document new variables in the matching `.env.example` and in
[docs/configuration.md](docs/configuration.md).

## Before you open a pull request

```sh
pnpm typecheck
pnpm lint            # pnpm lint:fix fixes most findings
pnpm test            # web: Vitest, API: bun test
pnpm unused          # knip: exports, files and dependencies nobody uses
pnpm e2e             # Playwright; locally set PLAYWRIGHT_CHROMIUM_PATH=/usr/bin/chromium (see apps/web/e2e/README.md)
```

CI runs all of these plus a Docker build.

## Rules

The binding rules are in [docs/coding-guidelines.md](docs/coding-guidelines.md); please read them before you change code.
Decisions that were made on purpose, so nobody raises them again, are in [docs/decisions.md](docs/decisions.md).

## Translations

All text goes through i18next, in English and German (`apps/web/src/i18n/locales/en` and `de`). The German text uses
the informal "du". A new string needs both languages.

## Database migrations

Change the schema in `apps/api/src/db/schema/`, export new tables from its index, then generate the migration:

```sh
pnpm --filter @risu/api db:generate
```

Commit the generated SQL and snapshot in `apps/api/drizzle`. Use one migration per pull request; if you change the
schema again before it is merged, delete your migration and regenerate it. Migrations run at API startup, after a copy
of the database. Never run `pnpm db:push` and never edit a migration that has been released.

## Commits and pull requests

- Short, imperative commit messages that say what changed ("Translate the shopping list save error").
- One topic per pull request; keep it small enough to review.
- Describe what changed and why, and how you checked it. Mention anything that needs attention when upgrading.
- Add a line to the `Unreleased` section of [CHANGELOG.md](CHANGELOG.md) for changes users will notice.

## License

By contributing you agree that your contribution is licensed under the [AGPL-3.0](LICENSE).
