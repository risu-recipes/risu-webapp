# Coding guidelines

How code is written in this project. They apply from phase 1 on and become the repo's
`CLAUDE.md` (`AGENTS.md` points to it). Patos is the reference for anything
not covered here, for code as well as infrastructure.

## UI: HeroUI first

- For any basic component (button, field, select, switch, tabs, chip, dialog, sheet,
  popover, menu, checkbox, radio, slider, avatar, badge, toast), use the HeroUI v3
  equivalent from `@heroui/react` and reach the design through its props (variant, size,
  color). Check the component's types in `node_modules/@heroui/react` before building
  anything of your own.
- If HeroUI gets close but not exact, accept the small difference. Consistency matters more
  than matching a mockup pixel for pixel.
- How things look (radius, height, colors, borders, shadows) is set once, globally: through
  the theme variables or a rule in `@layer components` in `apps/web/src/styles/global.css`.
  If a look should change, change it there for every instance, not on one component.
- Inline Tailwind classes are for layout (flex, grid, gap, spacing, width, position). Use
  them for looks only when nothing else makes sense, and use as few as possible. Something
  styled the same way twice becomes a global rule or a shared component.
- Use the theme colors (`bg-surface`, `text-muted`, `text-accent`, ...), never hex values in
  components.
- A row in a list card that leads somewhere (settings, admin, a sheet's menu) is a
  `SettingsRow` (`components/settingsRow`) inside a `ListBox`: icon, title, optional
  description, an optional `end` (a count, a chip) and the chevron. A row that opens a page gets
  `href` (it is a link then: address on hover, new tab), one that acts here gets `onPress`. A row
  of another kind that also leads somewhere draws its chevron with the `.list-chevron` class.
- Every page has one `h1` with its name. `AppShell` names the browser tab after it and moves
  focus to it after a change of page, so don't set `document.title` or move focus on arrival
  yourself.
- A paged list ends with the `Pager` (`components/pager`); it hides itself on a single page.
- Every back button goes back the same way, through `useBack(parent)` (`PageHeader` and `SubPage`
  use it, with `backTo` as the parent): to the previous page when the app has one, so its search
  and filters stay, else to the logical parent (home by default). Don't navigate to a fixed path.
- A bottom sheet never grows past the visible area (a rule in `global.css` caps it by the visual viewport, so the phone keyboard
  does not push its title and first field off screen); don't set a height on a sheet yourself, its body scrolls.
- Dialog and sheet footers dismiss with `ResponsiveDialog.Cancel` (tertiary, "Cancel"). Buttons
  in a footer or a page's `ActionFooter` get their size from `global.css`; don't pass `size`.
- A link inside running text uses the `.text-link` class. Status chips are `size="sm"
  variant="soft"` with a colour; tags (webhook events, step ingredients) are `size="sm"
  variant="secondary"`. A heading over a group of controls, on a page or in a sheet, is a
  `.section-label`.
- Who can see a recipe or collection is shown with the `VisibilityBadge`
  (`components/visibilityBadge`): a lock for private, a house for household, a globe for public.
- The design canvas is the target; its shared parts (button sizes, segmented control,
  danger styles, stepper, recipe card, list rows, sheet) map to one component or global rule
  each.

## Loading states

One small set, in `apps/web/src/components/loading/` (and the card grid). Each one is
named "Loading" for screen readers (translated) and fades in only after a short wait, so a
quick load shows nothing instead of a flicker. Never use HeroUI's `Spinner` or `Skeleton`
directly in a page.

- `PageLoading`: the whole screen is waiting (a route, the session, a recipe before the
  page can show anything). Large spinner with a cooking hint below it.
- `SectionLoading`: part of a page or a sheet is waiting (a settings card, an admin list,
  a sheet body). Medium spinner centred in the space the content will take.
- `InlineLoading`: a spot inside a row or line is waiting (the category chips, a single
  control in a card). Small spinner in the text colour.
- `CardGridLoading`: a grid of recipe or collection cards is waiting. Placeholder cards
  in the shape of the real ones.
- A button that is working gets `isPending`; a global rule in `global.css` shows the same
  small spinner before its label (in place of the icon on icon-only buttons), and React
  Aria tells screen readers. Do not put a spinner inside a button by hand.

## Errors

- A page that throws while showing ends in `RouteError` (`components/routeError`), the
  `errorElement` around every route: the translated error screen with "Try again" inside the
  app's frame, or "Reload" when the page's code of an older release is gone.
- In a form, a server error that belongs to a field shows only at that field (and clears when the
  field is edited, or the form cannot be sent again); any other error is a toast only. A change
  that needs a recent login offers "Log in again" (`utils/auth/reauth`). The account dialogs get
  this from `useAccountUpdate`.

## Components

- Keep components small and readable: a component should give an overview of what the
  screen does, not hide it under details. Split it when it grows past roughly 150 lines or
  does more than one job.
- Move logic out of components: calculations, formatting, filtering, sorting and
  validation go into pure functions in `lib/` (or `utils/` as today) and get unit tests;
  state and data loading go into hooks (`useRecipes`, `useRecipeFilter`).
- One exported component per file. A small once-used helper (about 5 to 15 lines) may
  stay in its parent's file.
- Keep the current style: function components typed as `FC`, named exports, camelCase
  folders and files (`pageHeader/pageHeader.tsx`), a folder per component or page with its
  sub-parts and tests next to it. Direct imports, no barrel `index.ts` files.
- Nest by feature (`pages/mealPlan/rules/...`); cross-cutting UI stays in `components/`.
  Nest a `lib/` or `hooks/` domain once it has 3 or more files.

## Shared code and types

- Anything both web and API need (wire types, zod schemas, validation rules, unit
  conversion, permission rules, branding) lives once in `packages/shared` and is imported
  on both sides. Never keep two copies that must be kept in step by hand.
- Within one app, write a helper once in its `lib/` and reuse it.

## API

- Hono routes stay thin; handlers live in `controllers/`, split when a controller mixes
  resources. Domain logic lives in `lib/<domain>/` (`mealPlan/`, `units/`, `permissions/`).
- Request and response bodies are validated with zod schemas from `packages/shared`.
- Every query goes through Drizzle; permission checks (owner, household, public, admin)
  happen in one place per resource, not scattered across handlers.
- Errors carry an `ErrorCode` beside the English message, for failures a user can act on;
  the web app shows them translated.
- Public endpoints live under `/api/v1` and follow REST conventions.

## Testing

- Every feature, and every fix a test could have caught, ships with tests. Nothing is done
  until the tests pass locally and in CI.
- Prefer a unit test close to the logic. Pure functions in `lib/` are always tested.
- Hooks and components with behavior get tests with Testing Library (as today).
- API: integration tests per route against a temporary SQLite database, including the
  permission cases (other user, household member, admin, logged out).
- End-to-end tests (Playwright, like Patos) cover the flows where pieces meet: login and
  2FA, adding a recipe, sharing, the meal plan to shopping list, household invites.
- Tests sit next to the code as `*.test.ts(x)`. The web keeps Vitest; the API uses
  `bun test`.

## Internationalization

- English is the source; German uses the informal "du". All user-facing text goes through
  i18next; no hard-coded strings in components.
- Translate whole sentences with placeholders, never assemble them from fragments. Plurals
  use `_one` / `_other`.
- Pure `lib/` functions don't return English text; they return a key or descriptor that a
  component translates.
- Numbers and units go through one formatter (German uses a decimal comma).
- A test fails when a key or placeholder exists in one language but not the other.
- Only English is in the main bundle; another language loads the first time it is used
  (`LOCALE_LOADERS` in `i18n/i18n.ts`), and the app renders once the start language is there.
  A test that switches language awaits `i18n.changeLanguage`.

## Comments and writing

- Comment only what the code cannot say: a non-obvious why, an outside constraint, a
  gotcha. Never narrate what the code does; prefer clearer names.
- No em dashes in code, comments, commits, docs or UI copy.

## Checks

- `pnpm typecheck`, `pnpm lint` and `pnpm test` pass before every commit; CI runs them plus
  the end-to-end tests on every pull request.
- `.env` files are never committed; `.env.example` documents the variables.
