# Coding guidelines

How code is written in this project. The rules apply to every change, also to those made with AI assistants (`CLAUDE.md`
and `AGENTS.md` point here).

## Where to change what

Paths of the web app start at `apps/web/src`, those of the API at `apps/api/src`.

| To change | Start at | Also |
| --- | --- | --- |
| A field of a recipe | `recipeFieldsSchema` (`packages/shared/src/recipe.ts`); the API document and the MCP tools follow it | Web: `getDefaultRecipe` (`models/recipe.ts`), a section of `pages/addRecipe`, `recipeJson.ts` and `recipeSchema.ts` in `pages/addRecipe/utils`, `aiInstructions.ts` and `exampleRecipe.ts` in `utils/recipeUtils`, `testRecipeJson.ts` (`packages/shared/src`, what both readers of the JSON must read alike), `pages/recipe` with `print`, `pages/shared/utils/sharedRecipe.ts`. Share links: `SharedRecipe` (`packages/shared/src/share.ts`). API: `db/schema/recipes.ts` and a migration, `recipes.ts` (saving) and `recipeView.ts` (reading) in `lib/recipes`, `lib/shares/sharedRecipe.ts`, `recipeDraft.ts` (`fromFile`) and `toRecipeJson.ts` (`parsing`) in `lib/imports`. AI: `aiRecipe.ts`, `changedRecipe.ts` and `recipeGroups.ts` in `lib/ai/recipe`, `recipeChanges.ts` (`utils/aiChat` in the web app) |
| A recipe in a list | How it looks: `components/recipe/recipeRow` (list) and `components/recipe/recipeTile` (cards). Which facts it shows: `components/recipe/recipeCard`, `pages/discover/discoverRecipeCard.tsx` | `components/loading/resultRowsLoading.tsx`, `components/lists/cardGrid/cardGridLoading.tsx`; the lists with a smaller row of their own (see [ui-components.md](ui-components.md)) |
| A filter of the recipe list | `recipeFilterUrlUtils.ts` (`pages/home/recipeFilter`) | `applyRecipeFilter.ts` and `filterSheet/filterSheet.tsx` there. Total time and difficulty are shared with Discover: `utils/recipeUtils/recipeFactFilter.ts` and `components/recipe/recipeFactChips` |
| A filter of Discover | `discoverQuerySchema` (`packages/shared/src/recipe.ts`) and `discoverFilter.ts` (`pages/discover`) | `discoverSheet.tsx` there. API: `lib/recipes/recipeList.ts` for the own recipes, `lib/communities/discoverList.ts` for those of other servers, `lib/recipes/library.ts` (gone recipes match no filter), the inputs in `lib/mcp` |
| A setting kept with the account | `preferencesSchema` and `PublicUser` (`packages/shared/src/user.ts`) | API: `db/schema/auth.ts` and a migration, `lib/auth/createAuth.ts` (`additionalFields`), `lib/auth/account/publicUser.ts`, `lib/openapi/schemas.ts`, `lib/mcp/profileTools.ts` (its description). Web: `pages/settings/appSettings` |
| A text of the app | `i18n/locales/en` and `i18n/locales/de`, one file per part of the app | Unit and e2e tests that name the English text |
| A mail | `lib/email/templates.ts` | Which notification sends it: `mailParts` in `lib/notifications/notify.ts`. The words of the calendar feed: `lib/mealPlan/feedText.ts` |
| A route of the API | `routes`, `controllers` | `lib/apiKeys/access.ts` (a new path below a known prefix is open to its scope at once), `lib/openapi/registry`, `docs/api.md`; two tests name what is missing |
| Who may see something | `lib/permissions/reader.ts` | The same rule for lists: `readerScopes.ts` and `recipeList.ts` in `lib/recipes`, `collections.ts` and `collectionView.ts` in `lib/collections`; pictures: `lib/images/imageAccess.ts` |
| What the AI chat can do | `lib/ai/actions/chatTools.ts` (which MCP tools it has) | A change: `aiActions.ts` (`packages/shared/src`) and `actionFacts.ts` there for what the card says, `actionText.ts` (`pages/aiChat/cards`) for its words. Something it reads: `readViews.ts` there |
| When a webhook is sent | `lib/webhooks/events.ts` | Sending: `service.ts`, `attempt.ts` and `outcome.ts` there; `docs/webhooks.md` |

`pnpm typecheck` finds most places you forgot. It misses the following, and whatever is missing there is lost without an
error:

- A field of a recipe: the import from a web page (`toRecipeJson.ts`), and the rules and the example for AIs. A field of
  an ingredient or a step is lost when the AI chat changes the recipe (`recipeGroups.ts`), and a change of any field is
  saved without being shown (`recipeChanges.ts`). If lists
  do not need the field, leave it out of `RecipeSummary`, and then out of `summaryOf` (`utils/recipeUtils/library.ts`)
  as well.
- A filter: `applyRecipeFilter` (it narrows nothing) and `filterAndSortToSearchParams` (it is gone after a reload).

## UI: HeroUI first

- For any basic component (button, field, select, dialog, menu, chip, ...) use the HeroUI v3 equivalent from
  `@heroui/react` and reach the design through its props (variant, size, color). Check the component's types in
  `node_modules/@heroui/react` before building anything of your own.
- Before you build a row, a sheet, a dialog, a badge or a loading state, look in [ui-components.md](ui-components.md):
  it says which component is used for what, and most things exist.
- If HeroUI gets close but not exact, accept the small difference. Consistency matters more than matching a mockup
  pixel for pixel.
- How things look (radius, height, colors, borders, shadows) is set once, globally: through the theme variables or a
  rule in `@layer components` in `apps/web/src/styles` (see "Styles" below). To change a look, change it there for every
  instance, not on one component.
- Inline Tailwind classes are for layout (flex, grid, gap, spacing, width, position). Use them for looks only when nothing
  else makes sense, and use as few as possible. Something styled the same way twice becomes a global rule or a shared
  component.
- Use the theme colors (`bg-surface`, `text-muted`, `text-accent`, ...), never hex values in components.
- The app itself is the reference for how a screen looks and works. A mockup is a proposal until it is built.
  Shared parts (button sizes, segmented control, danger styles, stepper, recipe card, list rows, sheet)
  map to one component or global rule each.
- Every page has one `h1` with its name. `AppShell` names the browser tab after it and moves focus to it after a change of
  page, so don't set `document.title` or move focus on arrival yourself.
- Every back button goes back through `useBack(parent)` (`PageHeader` and `SubPage` use it, with `backTo` as the parent):
  to the previous page when the app has one, so its search and filters stay, else to the logical parent (home by default).
  Don't navigate to a fixed path.
- After an update of the server, `useAppUpdate` (in `AppShell`) loads the app again right after a change of page. So
  nothing a person would miss may live only in memory across pages. A message on screen (a toast with "Undo") delays the
  reload.
- Loading data: `useAsync` for one request (a `load` that waits for the session returns `waitForAuth()`), `usePagedList`
  plus `LoadMore` for every "show more" list, `sharedRequest` for data many components need (the categories, the
  instance) so it is asked for once. No data library. After a change of your own call its `reload` (it keeps the data on
  screen, `retry` does not); don't count reloads by hand. A hook that reloads on a live event keys on the counter of its
  own data. For a single recipe, use `recipeVersionOf(live, id)`, so a change to another recipe leaves it alone.
- Never leave a place empty while it loads or after it failed: see "Loading states" in
  [ui-components.md](ui-components.md) and "Errors" below.

## Styles

`apps/web/src/styles` has one file per topic. `global.css` only imports them. The order matters: of two rules with the
same specificity, the later one wins.

- `theme.css`: the colours, radii and fonts of both themes, and the plain elements (`body`, headings).
- What every page shares: `heroui.css` (HeroUI's own classes), `text.css` (titles, labels, hints, links), `tints.css`
  (category and label colours, and the photo placeholder, tiles, badges and chips drawn in them), `lists.css` (list cards,
  their rows, reordering, rows to tick), `layout.css` (page column, navigation, footers), `loading.css`, `toasts.css`.
- One part of the app each: `recipe.css` (cards, rows and the recipe page), `cook.css`, `nutrition.css`, `editor.css`,
  `foods.css` (food pictures and fields), `mealPlan.css`, `aiChat.css`, `find.css` ("What can I cook?"), `settings.css` (also codes and
  links to copy, and connecting apps), `admin.css`. The print layout stays with its page (`pages/recipe/print/print.css`).

A new rule goes into the file for its part of the app, next to related rules. Once a second part uses it, move it to a
shared file. A HeroUI class changed for the whole app goes to `heroui.css`. One changed only inside one of our
components goes to that component's file (`.have-card .button`). Within a file the general rule comes before its
variants, and a comment stands right above the rule it explains. A new part of the app gets its own file once it has
more than a few rules, imported last.

## Errors

- A page that throws while rendering ends in `RouteError` (`components/states/routeError`), the `errorElement` around
  every route: the translated error screen with "Try again" inside the app's frame, or "Reload" when the page's code of
  an older release is gone (`loadPageCode` first reloads once by itself, and only when the server answers; code fetched
  ahead in the background never does). Above the providers and the router, `AppErrorBoundary`
  (`components/states/appErrorBoundary`) catches what the router cannot: a plain "Reload" screen that needs only the
  i18n instance.
- In a form, a server error that belongs to a field shows only at that field. It must clear when the field is edited, or
  the form cannot be sent again. Any other error is only a toast. A change that needs a recent login offers "Log in
  again" (`utils/auth/reauth`). The account dialogs get this from `useAccountUpdate`. A form that sets its field errors
  on submit is a HeroUI `Form` with `validationBehavior="aria"` (a plain `<form>` or the native default lets a field
  marked invalid block the next submit, also after the person fixed it).
- Loading has a matching error state: `ErrorState` for a whole page (with "Try again" and a way back), `SectionError`
  (`components/states/sectionError`, message and "Try again") for a list, card or sheet body that could not be loaded.
  Never leave a section empty or without a retry when its request failed. The one exception is "More like this" on the
  recipe page, which is simply left out: it is an extra at the end of the page that nobody misses or waits for.
- A screen that needs one recipe (the recipe page, cook mode, the editor) is wrapped in `RecipeGate`
  (`components/recipe/recipeGate`): it covers loading, not found (the screen may pass its own element), private and
  failed, and hands the loaded recipe to its children.
- A failed request becomes text in one place: `apiErrorMessage(error, fallback)` (`utils/apiErrorMessage`)
  maps our error codes and Better Auth's to translated texts and never shows the server's English message.
  Pass a `fallback` that names the action ("Could not save the recipe"). A new error code needs a text in
  `errorMessageKeys` or a place in `genericErrorCodes` (a test checks this). Toasts for actions go through
  `useToastAction`, which uses it (sign-in forms: `useAuthAction`, with the message in the form). What an action made is
  put into the state inside the action: `run(async () => setCreated(await create()), ...)`.

## Components

- Keep components small and readable: a component should give an overview of what the
  screen does, not hide it under details. Split it when it grows past roughly 150 lines or
  does more than one job.
- Move logic out of components: calculations, formatting, filtering, sorting and
  validation go into pure functions in `utils/` (the API: `lib/`) and get unit tests;
  state and data loading go into hooks (`useLibrary`, `useRecipe`).
- One exported component per file. A small helper used only once (about 5 to 15 lines) may stay in its parent's file.
- Lint refuses functions of more than 200 lines or 30 branches. That is generous: long is fine where splitting would
  only hide the order of things. A function that has to exceed it disables the rule, with the reason next to it.
- Keep the current style: function components typed as `FC`, named exports, camelCase folders and files
  (`pageHeader/pageHeader.tsx`), a folder per component or page with its sub-parts and tests next to it. Direct imports,
  no barrel `index.ts` files. Anything more than one folder up is imported with `@/` (`@/utils/...`, from `src`); lint
  checks this.
- Nest by feature (`pages/mealPlan/rules/...`); cross-cutting UI stays in `components/`, in a folder by kind (`dialogs`,
  `buttons`, `fields`, `lists`, `recipe`, `collection`, `links`, `states`, `badges`, `navigation`, `layouts`, `auth`, `loading`).
  Nest a `utils/`, `hooks/` or (API) `lib/` domain once it has 3 or more files.
- Where a file of the web app goes depends on who uses it. Used by one page, it goes in that page's folder (its pure
  helpers beside it, in a `utils/` there once there are three). Used by one component, it goes beside it. Used by
  several pages, it goes in `components/`, `hooks/` or `utils/`. These shared folders never import from `pages/` (a lint
  rule). When a second page needs something, move it; when only one is left, move it back. The skeletons in
  `components/loading/` stay together as one set.
- A button inside a `SearchBox` (like a filter button) is a `SearchFieldButton`: a plain
  `Button` there picks up the clear button's behaviour and focuses and empties the search.
  A search above a list uses `useBlurOnScroll`, so dragging the list closes the keyboard.

## Shared code and types

- Anything both web and API need (wire types, zod schemas, validation rules, unit
  conversion, permission rules, branding) lives once in `packages/shared` and is imported
  on both sides. Never keep two copies that must be kept in step by hand.
- Within one app, write a helper once in its `utils/` (web) or `lib/` (API) and reuse it.
- In the web app, read and write `localStorage` and `sessionStorage` only through `utils/deviceStorage` (both can throw), with
  keys called `risu.<name>`. What belongs to an account goes into `clearDeviceData`, too.
- A search in loaded data uses `textSearch` (`@risu/shared/text`: case, accents and outer spaces do not count), a sort
  by name `compareNames` (`utils/compareNames`: the app language, not the browser's).

## API

- Hono routes stay thin; handlers live in `controllers/`, split when a controller mixes
  resources. Domain logic lives in `lib/<domain>/` (`mealPlan/`, `recipes/`, `households/`), with its
  permission checks beside it (`recipes/permissions.ts`). Who may read a recipe or a collection is one rule for both,
  in `permissions/reader.ts`; `recipes/readerScopes.ts` is the same rule for lists, as SQL.
- Where to look: `<domain>Rows.ts` or `...View.ts` read and shape the data, `...Events.ts` tell devices and webhooks,
  the rest is named after what it does. Transports (`mcp/`, `controllers/`, `openapi/`) use the domains, never the other
  way around, except `lib/ai/actions`, which offers some MCP tools in the AI chat. `lib/auth/` has the guards and the session at the top, and `account/`, `password/`, `oidc/`, `setup/` and
  `hooks/` (what runs around Better Auth) below. `lib/imports/` has `fromLink/` (a web page) and `fromFile/` (exports of
  Risu and other apps, one module per format); how both read ingredients, times and schema.org data is in `parsing/`.
- Look for a helper before writing one: `users/owners.ts` (what people are called), `households/membership.ts` and
  `activeOwner.ts` (whose plan, list and staples), `live/tellDevices.ts`, `crypto/tokens.ts`, `config/appUrl.ts`,
  `http/` (`pathParam`, `parseJsonBody`, limits), `json.ts` (JSON others wrote), and in `packages/shared` `schemaParts.ts`
  and `calendarDate.ts`.
- A list reads its rows in a fixed number of queries, however long it is, and only the columns it shows
  (`summaryColumns` for recipes).
- Request and response bodies are validated with zod schemas from `packages/shared`. A documented answer that has a shared
  type is written with `answer<Type>()` (`openapi/schemas.ts`), so the compiler notices a missing field.
- A service function takes the context as `DbCtx`, `DbConfigCtx`, `NotifyCtx`, `ServiceCtx` or `AppContext`
  (all from `context.ts`), not its own `Pick<AppContext, ...>`. Take the narrowest that has what it uses.
  A function that only needs the database takes `Db`, `Reader` or `Writer` (from `db/connection.ts`; the last two also accept
  a transaction).
- Every query goes through Drizzle; permission checks (owner, household, public, admin)
  happen in one place per resource, not scattered across handlers.
- Errors carry an `ErrorCode` beside the English message (throw `CodedHttpException`, not Hono's plain one);
  the web app shows them translated.
- Anything the server fetches from a link a user gave (webhook targets, recipe import, servers in a community, recipe
  sources) goes through `lib/http/outbound/`: `targets.ts` checks the address (never metadata or reserved ranges, local
  ones only when the feature's `allow_private_targets` switch is on, or for the AI server an admin enters) and `pinnedFetch.ts`
  connects only to the addresses that passed, so DNS rebinding cannot lead it inward. Redirects are never followed by
  the transport: the caller checks each next address itself (see `lib/imports/fromLink/guardedFetch.ts`) and limits
  time, size and content type. Don't call `fetch` on a user's URL.
- Public endpoints live under `/api/v1` and follow REST conventions.

## Testing

- Every feature, and every fix a test could have caught, ships with tests. Nothing is done
  until the tests pass locally and in CI.
- Prefer a unit test close to the logic. Pure functions in `utils/` and `lib/` are always tested.
- Hooks and components with behavior get tests with Testing Library (as today).
- API: integration tests per route against a temporary SQLite database, including the
  permission cases (other user, household member, admin, logged out).
- End-to-end tests (Playwright) cover the flows where pieces meet: login and
  2FA, adding a recipe, sharing, the meal plan to shopping list, household invites.
- Tests sit next to the code as `*.test.ts(x)`. The web keeps Vitest; the API uses
  `bun test`.
- Both suites and the shared package run in `Pacific/Auckland` (`TZ`), far from UTC and with
  daylight saving, so code that assumes UTC fails. A test that shows a date builds its time in
  the local zone, or names a zone itself; daylight saving days are tested with fixed dates in
  `Europe/Berlin` (2026-03-29, 2026-10-25).
- API tests: `createTestContext` copies a migrated database and uses a cheap password hash, so
  a test does not pay for 50 migrations or scrypt. New tests use `call` and `createRecipe`
  (`src/test/apiHelpers.ts`) and `createHousehold` (`src/test/householdHelpers.ts`). Code only tests use lives in `src/test`. Do not sleep to get a later timestamp: `tick()` moves the clock
  (and the file calls `afterEach(restoreClock)`), mails are awaited with `test.mail.settled()`,
  and background work with `waitFor`/`flush` (`src/test/timing.ts`).
- Web tests: new page and hook tests use `renderWithProviders` / `renderHookWithProviders`
  (`src/test/renderWithProviders.tsx`) and mock only `api/*`. Older tests move over when they
  are touched anyway.
- E2E: the `setup` project creates the administrator before the other projects, so a spec can run alone. A spec that
  needs mail starts its own server and SMTP sink (`e2e/support/ownInstance.ts`, `smtpSink.ts`). A test runs on the
  phone project, and also on the desktop one when tagged `@desktop`. The desktop layout has a few journeys of its own in
  `desktop.spec.ts`. CI retries a failed test once and lists the ones that passed only on the retry
  (`e2e/support/flakyReporter.ts`).

## Internationalization

- English is the source; German uses the informal "du". All user-facing text goes through i18next; no hard-coded strings
  in components. The one exception is `index.html`, which holds its "app did not start" message in every language.
- Translate whole sentences with placeholders, never assemble them from fragments. Plurals
  use `_one` / `_other`.
- Pure functions don't return English text; they return a key or descriptor that a
  component translates.
- Numbers and units go through one formatter (German uses a decimal comma).
- A test fails when a key or placeholder exists in one language but not the other.
- Only English is in the main bundle; another language loads the first time it is used
  (`LOCALE_LOADERS` in `i18n/i18n.ts`), and the app renders once the start language is there.
  A test that switches language awaits `i18n.changeLanguage`.

## Comments and writing

- Comment only what the code cannot say: a non-obvious why, an outside constraint, a
  gotcha. Never narrate what the code does; prefer clearer names.
- Keep comments short, one line where possible.
- No em dashes in code, comments, commits, docs or UI copy.

## Checks

- `pnpm typecheck`, `pnpm lint` (without warnings) and `pnpm test` pass before every commit; CI runs them plus `pnpm unused`
  (knip), the end-to-end tests and a Docker build on every pull request.
- A lint rule that does not fit a place is switched off for that line, with the reason in a comment above it.
- `.env` files are never committed; `.env.example` documents the variables.
