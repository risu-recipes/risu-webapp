# UI components

Which component to use for what in the web app. The rules behind them (HeroUI first, looks set globally) are in
[coding-guidelines.md](coding-guidelines.md). Everything here lives in `apps/web/src/components/` unless a path says otherwise.

## Rows and lists

- **A row in a list card that leads somewhere** (settings, admin, a sheet's menu): `SettingsRow` inside a `ListBox`,
  with icon, title, optional description, an optional `end` (a count, a chip) and the chevron. A row that opens a page
  gets `href`, which makes it a link (address on hover, open in new tab). A row that acts in place gets `onPress`. Other
  kinds of rows that lead somewhere draw their chevron with the `.list-chevron` class.
- **A list whose order the user can change:** `SortableList`, with a drag handle at the start of each row (`renderItem` gets
  it). It works with a mouse, touch (Firefox on Android too) and the keyboard (Space, arrows, Space), with screen reader
  announcements in both languages. Don't build up and down buttons; where a row has a menu or a sheet of its own, "Move up"
  and "Move down" may stay in it as a fallback. Rows that begin with a picture get `picture-row`, which keeps the handle narrow. A drop is one move (`moveTo` in `utils/listOps`) and one save.
- **A long list that is fully loaded** (client-side filtering): drawn in chunks with `useProgressiveList` (`hooks/`). An
  `IntersectionObserver` sentinel after the `CardGrid` adds the next chunk; no "load more" button.
- **A paged list** (admin) ends with the `Pager` (`pages/admin/pagedList`), which hides itself on a single page. A "show more" list ends with `LoadMore`.
- **Recipes in My recipes and Discover** are shown in `RecipeItems`, as a list or as cards (`useRecipeView`), and use
  `RecipeItemsLoading` while loading. One recipe is a `RecipeRow` or a `RecipeTile`, which take the same facts; the
  pages use them through `RecipeCard` and `DiscoverRecipeCard`, which choose the facts.
- **Selecting several entries of a list** is built from `components/lists/selection`: `useSelection` (what is selected,
  as an entry in the history), `SelectButton`, `SelectionHeader` with the count, `useHoldToSelect` (the entry carries
  `data-select-id`) and `useBatchRun` for one request with its message and undo. The entries are the same rows and cards
  with `onToggle` or `check`, which makes each one checkbox (`SelectCheck`). Pass the same function each time, or a tap
  draws the whole list again. Batch actions on recipes are in `components/recipe/recipeBatch`.
- **Holding something with a finger** uses `useLongPress` on the surrounding element, with the class `long-press-area`.
  No click, link menu or text selection follows, and scrolling does not count as a long press. There is always a button
  that does the same.
- **Another large row that opens a recipe** (the results of "What can I cook?", a saved recipe that is gone) is a
  `RecipeRowLink` in a `.list-row`, with a picture sized by `recipeRowPhoto`. Lists with a smaller picture draw a row of their
  own: a collection (`CollectionRecipeRow`), the meal plan's add sheet (`PickerRow`) and the cooking history
  (`CookingRow`).
- **Where a recipe from elsewhere is** is a `ServerName`: the name of the server or source with its icon. Its key, page and
  picture come from `utils/recipeUtils/discoverRecipe.ts`.
- **A search field** is a `SearchBox` (its label is the placeholder, too, unless it gets one); a filter button goes
  inside it as a child (`FilterSheetButton`, with a dot while a filter is on). A search kept in the URL uses
  `useUrlSearchText`: the URL updates after a pause in typing, and clearing applies at once.

## Form controls

- **The six-digit code** of an authenticator app uses `CodeInput`. Choosing a password uses `NewPasswordFields`; a
  single password, like the current one, is a `PasswordField`.
- **One of several named options in a select** is an `OptionSelect`. The language, the aisle (with icons) and the draft to
  restore (none chosen at first) have selects of their own.
- **A small whole number to set in a row of a card** (how many backups to keep, the monthly AI limit) is a `NumberRow`.
- **One of a few options behind a row or button** (language, theme, who can see a recipe) is a `ChoiceSheet`: a tap chooses
  and closes it.
- **A value of a form that is chosen in a sheet** (what a food contains, the diet of a rule) is a `SheetField`: it looks like
  a field and opens the sheet.
- **One of a few options in view, each with a line of explanation,** is a `ChoiceList`; the diet is a `DietChoice`. What foods
  contain is chosen with `ContentChips` and written with `contentsLine` or `contentsInText` (`utils/foods/contentText`).
  `UnsuitableMark` warns of contents that do not suit somebody.
- **One of two to four options in view** is a `SegmentedControl`; with a heading of its own a `ChipGroup layout="segmented"`.
- **A setting that is on or off** is a `SwitchRow`, in cards, forms and sheets alike.

- **The picture of a form** (recipe, collection) is a `PictureField` with `usePhotoEditor`: choose, change, remove, and
  adjust which part shows. It sits among the sections of the form, which are dimmed while the picture is being adjusted.
  Wherever a cover is drawn, it gets `style={objectPosition(coverPosition)}`; `RecipePhoto`, `RecipeTile` and
  `CollectionCover` do so.

## Buttons and chips

- **Icon buttons side by side** are 12 px apart through one rule in `heroui.css`: put them in a `flex` row without a gap
  of its own (a row that holds more takes `gap-3` or more). Only controls that act as one unit (the stars, a joined
  group) sit closer together.
- **A `⋯` button** is a `MenuSheet`: it always opens a sheet of `SettingsRow`s, on every page and row, never a dropdown.
  A button that has to ask which of two things is meant ("Add group") opens the same sheet through `trigger`. A switch
  goes above the rows, passed as children. The recipe page and cooking mode have their own sheets because they hold more
  than that.
- **Rows of toggle buttons** (one or many on, wrapping, a scrolling row, the weekdays, an icon grid) are the `ChipGroup`; don't
  build a `ToggleButtonGroup` by hand. The labels of recipes as chips to choose from are `LabelOptions`, which uses it
  (`isOneLine` for one row that scrolls). Labels and categories keep their own colour and icon wherever they show, also
  when chosen; the accent colour is never used for them. A category as a chip is made with `categoryOption`
  (`utils/recipeUtils`).
- **Status chips** are `size="sm" variant="soft"` with a colour; tags (webhook events, step ingredients) are `size="sm"
  variant="secondary"`.
- **Who can see a recipe or collection** is shown with the `VisibilityBadge`: a lock for private, a house for household, a globe
  for public. It is also shown on other people's household recipes and collections (cards and the recipe page), so members see
  why they can read them.
- **A button that is working** gets `isPending`; a global rule in `loading.css` shows the small spinner before its label (in
  place of the icon on icon-only buttons), and React Aria tells screen readers. Do not put a spinner inside a button by hand.
  The one exception is the button of "What can I cook?", which stays usable while it counts again and has the spinner in place
  of its chevron.
- **Buttons that share one pending state** use `AsyncButton` with `isDisabled={isPending}`: the spinner is on the one that was
  pressed, the others are only disabled.

## Sheets and dialogs

- **Size:** a bottom sheet never grows past the visible area (a rule in `heroui.css` caps it by the visual viewport, so the
  phone keyboard does not push its title and first field off screen). Don't set a height on a sheet; its body scrolls.
- **Closing** a `ResponsiveDialog` by a swipe, Escape or a tap behind it first blurs the field being typed in, so a
  number field hands over what was typed. A form still discards it, as nothing is kept before Save. The `onOpenChange`
  of a form that asks before losing changes runs only on these three ways of closing; `Cancel` closes without asking.
- **A sheet for a row that another person's change can move or remove** is owned by the page, not by the row.
- **A line under the title** (what the sheet is about, "For your 2 own recipes") is the `description` of a
  `ResponsiveDialog` or a `ChoiceSheet`.
- **Footers** dismiss with `ResponsiveDialog.Cancel` (tertiary, "Cancel"). Buttons in a footer or a page's `ActionFooter` get
  their size from `heroui.css`; don't pass `size`.
- **Every "are you sure?"** is the one `ConfirmDialog`: a title, a body, and optionally a typed name to confirm
  (`typedName`), a third button (`extraAction`), a custom cancel label and a status ("danger" red, "warning" amber,
  "accent" neutral). With `staysWhilePending` it cannot be closed while its action runs (restoring a backup).
  `DeleteDialog`, `DiscardDialog`, `ConflictDialog` and `ReportActionDialog` are thin uses of it; don't build another
  `AlertDialog` by hand. Revoking an invite or a link is a `RevokeButton`, which asks first.
- **A link or code just made** (invite, share and reset links) is a `CreatedLinkCard` (copy field, optional Close, and the
  "shown once" warning unless it can be copied again later, as share links can). A secret made in a sheet is a `SecretSheet`.

## Text, headings and boxes

- **A page that has nothing to show** (empty, not found, gone, private) is a `PageState`: icon, title, one line and
  buttons. A page that could not be loaded is an `ErrorState`, which has "Try again" and a way back. A part of a page
  that could not be loaded is a `SectionError`.
- **A message inside a page, form or sheet** is a `Notice` (danger, warning, success or plain); don't write a raw `Alert`. The
  small lock line under the logs is a `LockNote`.
- **A short message about what was just done or failed** is HeroUI's `toast()` (for actions through `useToastAction`),
  drawn by `Toasts` (`states/toasts`). Its button is an icon made with `toastAction(icon, name, onPress)`, so the
  message and the icon have to say what it does. A toast that can undo the action is `undoToast`.
- **Text that comes from outside** (an app's name on the connect pages) is wrapped in `<bdi>`, so right-to-left text cannot
  reorder the words around it. A string with the name is a `Trans` with a `<name>` tag.
- **A link inside running text** uses the `.text-link` class.
- **A part of a page or sheet with a small heading** (usually over a card) is a `Section`: its label is an `h2`, in a
  sheet an `h3` (`level={3}`), and `isFlush` where no card stands below it. For a heading that shares its line with
  something else, or sits between controls, use the `.section-label` class by hand. The label of a control inside a form
  that has no text field of its own (chips, rating) is a `.field-label`, set like the label of a text field, so a form
  has one label style.
- **A sub-page** puts its intro in `SubPage`'s `intro` prop, not in a heading of its own (the title is in the top bar).
- **A box** is a `Card` (`list-card` for rows), not a bordered `div`.

## Page frame

- **A page of the main navigation** goes in the route group with `handle={{ hasTabBar: true }}` in `pages/router.tsx`;
  that is all it needs for the tab bar.
- **The mobile tab bar** is `position: fixed` at the bottom of the screen with a fixed height (`--tab-bar-height` plus the safe
  area), and `.app-column--tab-bar` leaves that room under the page. Don't size it with `dvh` or make it `sticky` inside a
  dvh-high column: with a retracting browser toolbar (Firefox on Android) it jumps and leaves a gap.
- **The bar for selected entries** (`.selection-bar` with `SelectionBarButton`s, two to four) has the place and height of the tab bar, which the
  `AppShell` leaves out meanwhile, so the page does not move.
- **The recipe's print layout** (`pages/recipe/print`) is the one place with its own fixed light design, in `print.css` (colours
  there are its own, not theme colours). Nothing of it is in the DOM until the recipe is first printed; from then on it
  stays (hidden on screen), because Chrome on Android sends `afterprint` before it captures the page. The Print entry calls
  `requestPrint()` (`printRequest.ts`) instead of `window.print()`, so the layout is drawn first. `PrintRecipe` goes inside the
  `RecipePageContext`, as on the recipe and shared pages.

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
- `WorkingState`: takes the place of a page while the server does something long that was asked for (restoring a
  backup, reading a recipe with AI). Large spinner, title and maybe a text that changes; the heading gets the focus. Shows at once.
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
- `PlanLoading`: the days of the meal plan (day cards with meal slots).
- `ShoppingLoading`: the shopping list (add field and cards of item rows).
- `HeaderGridLoading`: a header above recipes; `variant="profile"` (centred avatar, grid of
  cards) or `"collection"` (picture, name, rows).
- `FormLoading`: label and input fields, in a card or bare (admin and plan settings,
  notification settings, rule and recipe editing).
- `StatTilesLoading`: the admin overview's number tiles.
- `UserLoading` and `ReportLoading`: a user and a report in the admin area.
- `ChipsLoading`: a row of toggle-button chips (the category row under the search on home).
- `FoodChipsLoading`, `PhotoTilesLoading` and `ResultRowsLoading`: "What can I cook?" (groups of food chips, recipes to
  pick in three columns, and result rows with a larger photo and no card).
