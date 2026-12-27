# Contributing

Thanks for helping out. Please open an issue first for anything bigger than a small fix, so we can agree on the direction.

## Setup

You need Node 24, pnpm 9 and Bun 1.5 (the API runs on Bun).

```sh
pnpm install
cp apps/api/.env.example apps/api/.env      # set RISU_SERVER_PUBLIC_URL=http://localhost:5173
cp apps/web/.env.example apps/web/.env
pnpm dev
```

Never commit `.env` files. Document new variables in the matching `.env.example` and in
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

Please read [docs/coding-guidelines.md](docs/coding-guidelines.md) before you change code. The reasons behind some
choices are explained in [docs/decisions.md](docs/decisions.md).

## Translations

All text goes through i18next, in English and German (`apps/web/src/i18n/locales/en` and `de`). The German text uses
the informal "du". A new string needs both languages.

## Database migrations

Change the schema in `apps/api/src/db/schema/`, export new tables from its index, then generate the migration:

```sh
pnpm --filter @risu/api db:generate
```

Commit the generated SQL and snapshot in `apps/api/drizzle`. Use one migration per pull request. If you change the
schema again before it is merged, delete your migration and regenerate it. Migrations run at API startup, after the
database has been copied. Never run `drizzle-kit push`, and never edit a migration that has been released.

## Commits and pull requests

- Short, imperative commit messages that say what changed ("Translate the shopping list save error").
- One topic per pull request. Keep it small enough to review.
- Describe what changed and why, and how you checked it. Mention anything people need to watch out for when upgrading.
- Add a line to the `Unreleased` section of [CHANGELOG.md](CHANGELOG.md) for changes users will notice.

## License

By contributing you agree that your contribution is licensed under the [AGPL-3.0](LICENSE).
