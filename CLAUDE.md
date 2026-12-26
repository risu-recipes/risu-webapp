# Risu

Risu is a self-hosted recipe app (phone-first web app plus API), shipped as one Docker image.
The web app talks to the API (Better Auth for sign-in, `/api/v1` for data).

## Where things are

- `apps/web`: Vite + React + HeroUI app (Vitest + Testing Library, Playwright in `e2e/`)
- `apps/api`: Bun + Hono + Drizzle (SQLite) API; it serves the built web app when `RISU_SERVER_WEB_DIR` is set
- `packages/shared`: code both apps use (`@risu/shared`, consumed as TypeScript source)
- `packages/eslint-config`: the shared ESLint rules
- `packaging/`: installs without Docker (Proxmox, Debian), packed from the image by `.github/scripts/build-archive.sh`
- `docs/how-it-works.md`: the rules of the app (who sees what, households, meal plan, data model)
- `docs/screens.md`: what each screen does; with the app itself the reference for how it looks and works
- `docs/configuration.md`: every setting (`RISU_*` env vars, `config.yaml`)
- `docs/decisions.md`: what was decided on purpose, with the reason; do not raise these again
- `docs/ui-components.md`: which component to use for what

## Commands

Run from the repository root with pnpm (Turbo runs them per package).

- `pnpm dev`, `pnpm dev:web`, `pnpm dev:api`
- `pnpm typecheck`, `pnpm lint` (`pnpm lint:fix`), `pnpm test`, `pnpm build`
- `pnpm e2e`: Playwright against the built web app served by the API; locally set
  `PLAYWRIGHT_CHROMIUM_PATH` to your system Chromium (for example `/usr/bin/chromium`) (see `apps/web/e2e/README.md`)
- `pnpm unused`: knip, which lists exports, files and dependencies nobody uses
- Web tests use Vitest, API tests use `bun test`

Typecheck, lint (no warnings) and tests must pass before every commit; CI also runs knip, the e2e tests and a Docker build.

## Rules

The binding rules are in [docs/coding-guidelines.md](docs/coding-guidelines.md), with a table of where to change what. Read it before changing code. In short:

- HeroUI components first; looks are set globally in `apps/web/src/styles`, one file per topic, inline Tailwind only for layout
- Small components, logic in tested functions (`utils/` in the web app, `lib/` in the API) and hooks, no barrel files
- Shared code and types live once in `packages/shared`
- Routes stay thin, domain logic in `lib/<domain>/`, bodies validated with zod, permission checks in one place per resource
- Every feature and fix ships with tests (unit close to the logic, API integration tests on a temporary SQLite database including permission cases, e2e where pieces meet)
- All text goes through i18next, English and German (informal "du")
- Comment only a non-obvious why; no em dashes anywhere

## Never

- Never run `pnpm db:push`. Migrations are generated with `drizzle-kit generate`, committed, and run at API startup.
- Never commit `.env` files or secrets; document variables in `.env.example`.
