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
- Icon buttons side by side are 12 px apart through one rule in `global.css`: put them in a `flex` row without a gap of its own
  (a row that holds more takes `gap-3` or more). Only controls that are one thing (the stars, a joined group) are closer.
- A `⋯` button is a `MenuSheet` (`components/menuSheet`): it always opens a sheet of `SettingsRow`s, on every page and row, never a
  dropdown. A button that has to ask which of two things is meant ("Add group") opens the same sheet through `trigger`. A switch goes above the rows as its children. The recipe page and cooking mode have sheets of their own, as they hold more than that.
- A list whose order the user can change is a `SortableList` (`components/sortableList`) with a drag handle at the start of
  each row (the `renderItem` gets it): dnd-kit, so it works with a mouse, touch (Firefox on Android too) and the keyboard (Space,
  arrows, Space), with screen reader announcements in both languages. Don't build up and down buttons; where a row has a menu
  or a sheet of its own, "Move up" and "Move down" may stay in it as a fallback. A drop is one move (`moveTo` in `utils/listOps`) and one save.
- A long list that is fully loaded (client-side filtering) is drawn in chunks with `useProgressiveList` (`pages/home`): an
  `IntersectionObserver` sentinel after the `CardGrid` adds the next chunk, no "load more" button.
- Loading data: `useAsync` for one request (a `load` that waits for the session returns `waitForAuth()`), `usePagedList`
  plus `LoadMore` (`components/loadMore`) for every "show more" list. No data library. A hook that reloads on a live
  event keys on the counter of its own data; a recipe on `recipeVersionOf(live, id)`, so another recipe changing leaves it alone.
- A search field that lives in the URL uses `useUrlSearchText` (typing pauses, then the URL; cleared at once).
- Every page has one `h1` with its name. `AppShell` names the browser tab after it and moves
  focus to it after a change of page, so don't set `document.title` or move focus on arrival
  yourself.
- A paged list ends with the `Pager` (`components/pager`); it hides itself on a single page.
- Every back button goes back the same way, through `useBack(parent)` (`PageHeader` and `SubPage`
  use it, with `backTo` as the parent): to the previous page when the app has one, so its search
  and filters stay, else to the logical parent (home by default). Don't navigate to a fixed path.
- A bottom sheet never grows past the visible area (a rule in `global.css` caps it by the visual viewport, so the phone keyboard
  does not push its title and first field off screen); don't set a height on a sheet yourself, its body scrolls.
- The mobile tab bar is `position: fixed` at the bottom of the screen with a fixed height (`--tab-bar-height` plus the
  safe area), and `.app-column--tab-bar` leaves that room under the page. Don't size it with `dvh` or make it `sticky`
  inside a dvh-high column: with a retracting browser toolbar (Firefox on Android) it jumps and leaves a gap.
- Closing a `ResponsiveDialog` by a swipe, Escape or a tap behind it leaves the field being typed in first, so a number field
  hands over what was typed. A form still drops it, as nothing is kept before its Save. The `onOpenChange` of a form that
  asks before losing changes only runs then; `Cancel` closes without asking. A sheet of a row that another person's change
  can move or remove is kept by the page, not by the row.
- Dialog and sheet footers dismiss with `ResponsiveDialog.Cancel` (tertiary, "Cancel"). Buttons
  in a footer or a page's `ActionFooter` get their size from `global.css`; don't pass `size`.
- Every "are you sure?" is the one `ConfirmDialog` (`components/confirmDialog`): a title, a body, and optionally a
  typed name to confirm (`typedName`), a third button (`extraAction`), a custom cancel label and a status
  ("danger" red, "warning" amber, "accent" neutral). `DeleteDialog`, `DiscardDialog`, `ConflictDialog` and
  `ReportActionDialog` are thin uses of it; don't build another `AlertDialog` by hand. Revoking an invite or a link
  is a `RevokeButton` (`components/revokeButton`), which asks first.
- A link or code just made (invite, share and reset links) is a `CreatedLinkCard` (copy field, optional Close, and the
  "shown once" warning unless it can be copied again later, as share links can); a secret made in a sheet is a
  `SecretSheet`.
- A message inside a page, form or sheet is a `Notice` (`components/notice`: danger, warning, success or plain);
  don't write a raw `Alert`. The small lock line under an admin list is a `LockNote`.
- Text that comes from outside (an app's name on the connect pages) is wrapped in `<bdi>` where it is shown, so
  right-to-left text cannot reorder the words around it. A string with the name is a `Trans` with a `<name>` tag.
- A link inside running text uses the `.text-link` class. Status chips are `size="sm"
  variant="soft"` with a colour; tags (webhook events, step ingredients) are `size="sm"
  variant="secondary"`. A heading over a group of controls, on a page or in a sheet, is a
  `.section-label`. The label of a control inside a form that has no text field of its own (chips,
  rating) is a `.field-label`, set like the label of a text field, so a form has one label style.
- Rows of toggle buttons (one or many on, wrapping, a scrolling row, the weekdays, an icon grid) are the
  `ChipGroup` (`components/chipGroup`); don't build a `ToggleButtonGroup` by hand. A sub-page puts its intro
  in `SubPage`'s `intro` prop, not in a heading of its own (the title is in the top bar), and a box is a
  `Card` (`list-card` for rows), not a bordered `div`. The recipe cards of home and Discover are one
  `RecipeTile`.
- Who can see a recipe or collection is shown with the `VisibilityBadge`
  (`components/visibilityBadge`): a lock for private, a house for household, a globe for public. It is also shown on other people's household recipes and collections (cards and the recipe page), so members see why they can read them.
- The recipe's print layout (`pages/recipe/print`) is the one place with its own fixed light design, in `print.css` (colours there
  are the mockups', not theme colours). Nothing of it is in the DOM until the recipe is first
  printed; from then on it stays (hidden on screen), because Chrome on Android sends `afterprint` before it captures the
  page. The Print entry calls `requestPrint()` (`printRequest.ts`) instead of `window.print()`, so the layout is drawn first.
  `PrintRecipe` goes inside the `RecipePageContext`, as on the recipe and shared pages.
- The design canvas is the target; its shared parts (button sizes, segmented control,
  danger styles, stepper, recipe card, list rows, sheet) map to one component or global rule
  each.

## Loading states

One small set, in `apps/web/src/components/loading/` (and the card grid). Each one is
named "Loading" for screen readers (translated) and fades in only after a short wait, so a
quick load shows nothing instead of a flicker. Never use HeroUI's `Spinner` or `Skeleton`
directly in a page.

**Skeleton or spinner?** A place gets a skeleton when the user can already anticipate the
content: a list of rows, a recipe page, a form. It keeps a spinner when the content could still
turn out to be something else (a redirect, an error, another page): the app shell and lazy
routes, login, sign-up, forgot password and setup, connect and household join, cooking mode,
the "recipe unavailable" page and the report sheet. A skeleton copies the real layout (sizes,
card padding, gaps, row heights to within a pixel or two) so nothing jumps when the content arrives. Pick the shape that matches the
screen; add a new shape only when none does. In tests look for `getByRole("status", { name: "Loading" })`,
not for the shape.

Spinners:

- `PageLoading`: the whole screen is waiting and nothing can be anticipated (a route, the
  session, cooking mode). Large spinner with a cooking hint below it.
- `SectionLoading`: part of a page or a sheet is waiting and its shape is unknown (the
  report sheet, household join). Medium spinner centred in the space the content will take.
- `InlineLoading`: a spot inside a row or line is waiting (a single
  control in a card). Small spinner in the text colour.

Spinners appear after 300 ms (`loading-delay`), so a fast load shows nothing. Skeletons show
right away: a delayed skeleton would flash in just before the content on a load of about
half a second, which looks worse than no skeleton at all.

Skeletons:

- `CardGridLoading`: a grid of recipe or collection cards (home, discover, collections).
- `RecipeLoading`: the recipe page and the shared recipe page (photo, title, facts, tabs, lines).
- `RowsLoading`: a list card of rows (admin and settings lists, share links, sessions). The
  props describe the real row so the card has the real height: `variant` (`separated` rows or `menu`
  rows set in the card), `lead` (icon, avatar, handle), `lines` of small text under the title (or no
  `hasTitle`), `trailing` (chevron, chip, button, icon buttons) and `padding`. Match the most common row of the page.
- `CardsLoading`: lists whose entries are cards of their own (`variant` `webhook` or `rule`).
- `NotificationRowsLoading`: the notification list (unread dot, avatar, text, delete button).
- `SwitchRowsLoading`: rows of switches with a description (notification settings).
- `SettingCardLoading`: the card of a single setting with a button (two-factor).
- `EditListLoading`: the shape of an `EditList` (admin categories and labels, connected AIs):
  rows with an icon tile and a pencil, and the new button when the list has one.
- `PhotoRowsLoading`: rows in sheets with a small photo (recipe picker, add to shopping list,
  which also has `hasStepper`) or a tick box (`lead="checkbox"` with `hasNewButton`, add to
  collection); `bordered` frames them like the sheet's list.
- `PlanLoading`: the meal plan week (day cards with meal slots).
- `ShoppingLoading`: the shopping list (add field and cards of item rows).
- `HeaderGridLoading`: a header above recipes; `variant="profile"` (centred avatar, grid of
  cards) or `"collection"` (picture, name, rows).
- `FormLoading`: label and input fields, in a card or bare (admin and plan settings,
  notification settings, rule and recipe editing).
- `StatTilesLoading`: the admin overview's number tiles.
- `ChipsLoading`: a row of toggle-button chips (the category row under the search on home).
- `FoodChipsLoading`, `PhotoTilesLoading` and `ResultRowsLoading`: "What can I cook?" (groups of food chips, recipes to
  pick in three columns, and result rows with a larger photo and no card).
- A button that is working gets `isPending`; a global rule in `global.css` shows the same
  small spinner before its label (in place of the icon on icon-only buttons), and React
  Aria tells screen readers. Do not put a spinner inside a button by hand. The one exception is the button of "What can
  I cook?", which stays usable while it counts again and has the spinner in place of its chevron.
- Buttons that share one pending state use `AsyncButton` (`components/asyncButton`) with `isDisabled={isPending}`: the
  spinner is on the one that was pressed, the others are only disabled.

## Errors

- A page that throws while showing ends in `RouteError` (`components/routeError`), the
  `errorElement` around every route: the translated error screen with "Try again" inside the
  app's frame, or "Reload" when the page's code of an older release is gone. Above the providers and
  the router, `AppErrorBoundary` (`components/appErrorBoundary`) catches what the router cannot: a plain
  "Reload" screen that needs only the i18n instance.
- In a form, a server error that belongs to a field shows only at that field (and clears when the
  field is edited, or the form cannot be sent again); any other error is a toast only. A change
  that needs a recent login offers "Log in again" (`utils/auth/reauth`). The account dialogs get
  this from `useAccountUpdate`. A form that sets its field errors on submit is a HeroUI `Form` with
  `validationBehavior="aria"` (a plain `<form>` or the native default lets a field marked invalid block the next submit,
  also after the person fixed it).

- Loading has a matching error state: `ErrorState` for a whole page (with "Try again" and a way back), `SectionError`
  (`components/sectionError`, message and "Try again") for a list, card or sheet body that could not be loaded.
  Never leave a section empty or without a retry when its request failed. The one exception is "More like this" on the
  recipe page, which stays away: it is an extra at the end of the page that nobody misses or waits for.
- A screen that needs one recipe (the recipe page, cook mode, the editor) is wrapped in `RecipeGate`
  (`components/recipeGate`): it covers loading, not found (the screen may pass its own element), private and
  failed, and hands the loaded recipe to its children.
- A failed request becomes text in one place: `apiErrorMessage(error, fallback)` (`utils/apiErrorMessage`)
  maps our error codes and Better Auth's to translated texts and never shows the server's English message.
  Pass a `fallback` that names the action ("Could not save the recipe"). A new error code needs a text in
  `errorMessageKeys` or a place in `genericErrorCodes` (a test checks this). Toasts for actions go through
  `useToastAction`, which uses it.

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
- A button inside a `SearchField` (like a filter button) is a `SearchFieldButton`: a plain
  `Button` there picks up the clear button's behaviour and focuses and empties the search.
  A search above a list uses `useBlurOnScroll`, so dragging the list closes the keyboard.

## Shared code and types

- Anything both web and API need (wire types, zod schemas, validation rules, unit
  conversion, permission rules, branding) lives once in `packages/shared` and is imported
  on both sides. Never keep two copies that must be kept in step by hand.
- Within one app, write a helper once in its `lib/` and reuse it.

## API

- Hono routes stay thin; handlers live in `controllers/`, split when a controller mixes
  resources. Domain logic lives in `lib/<domain>/` (`mealPlan/`, `units/`, `permissions/`).
- Request and response bodies are validated with zod schemas from `packages/shared`.
- A service function takes the context as `DbCtx`, `DbConfigCtx`, `NotifyCtx`, `ServiceCtx` or `AppContext`
  (all from `context.ts`), not its own `Pick<AppContext, ...>`. Take the narrowest that has what it uses.
- Every query goes through Drizzle; permission checks (owner, household, public, admin)
  happen in one place per resource, not scattered across handlers.
- Errors carry an `ErrorCode` beside the English message, for failures a user can act on;
  the web app shows them translated.
- Anything the server fetches from a link a user gave (webhook targets, recipe import) goes through
  `lib/http/outbound/`: `targets.ts` checks the address (never metadata or reserved ranges, local ones only when
  the feature's `allow_private_targets` switch is on) and `pinnedFetch.ts` connects only to the addresses that passed, so
  DNS rebinding cannot lead it inward. Redirects are never followed by the transport: the caller checks each next
  address itself (see `lib/recipes/import/guardedFetch.ts`) and limits time, size and content type. Don't call `fetch` on a user's URL.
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
- Both suites and the shared package run in `Pacific/Auckland` (`TZ`), far from UTC and with
  daylight saving, so code that assumes UTC fails. A test that shows a date builds its time in
  the local zone, or names a zone itself; daylight saving days are tested with fixed dates in
  `Europe/Berlin` (2026-03-29, 2026-10-25).
- API tests: `createTestContext` copies a migrated database and uses a cheap password hash, so
  a test does not pay for 30 migrations or scrypt. New tests use `call` and `createRecipe`
  (`src/test/apiHelpers.ts`). Do not sleep to get a later timestamp: `tick()` moves the clock
  (and the file calls `afterEach(restoreClock)`), mails are awaited with `test.mail.settled()`,
  and background work with `waitFor`/`flush` (`src/test/timing.ts`).
- Web tests: new page and hook tests use `renderWithProviders` / `renderHookWithProviders`
  (`src/test/renderWithProviders.tsx`) and mock only `api/*`. Older tests move over when they
  are touched anyway.
- E2E: the `setup` project creates the administrator before the other projects, so a spec
  runs alone. A spec that needs mail starts its own server and SMTP sink
  (`e2e/support/mailInstance.ts`, `smtpSink.ts`). The desktop layout has its own few journeys
  in `desktop.spec.ts`; the other specs run on the phone project. CI retries a failed test
  once and lists the ones that passed only on the retry (`e2e/support/flakyReporter.ts`).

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
