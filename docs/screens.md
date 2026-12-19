# Screens (draft)

Started 2026-12-16 as part of the [self-hosting plan](self-hosting-plan.md). Status: **new** =
doesn't exist yet, **change** = exists and needs changes, **same** = stays as it is.

## Setup and login

| Screen | Route (draft) | Status | Phase | Contents |
|---|---|---|---|---|
| First-run setup | `/setup` | new | 2 | Shown only while no user exists: instance name, first admin account (with a username suggested from the name, and the password asked twice), default language (which also switches the page, so there is no second language select). Skipped if the admin is created from config |
| Login | `/login` | change | 2 | Email + password (show / hide toggle), a button per OIDC provider, link to "forgot password" (only with SMTP), "Just browsing?" link when visitors may see public content, language select. Hide password form if password login is off |
| 2FA code | `/login/2fa` | new | 2 | Authenticator code, "use a backup code" |
| Register | `/register` | change | 2 | Only when registration is open, or with an invite link. OIDC buttons, then name, username (suggested from the name, live "taken" check), email + password + repeat password (both with show / hide), language select. An OIDC sign-up gets a username made from the provider's name |
| Accept invite | `/invite/:token` | new | 2 | Shows the instance name and inviter; create account or log in via OIDC |
| Forgot password | `/forgot-password` | change | 2 | Only with SMTP; otherwise text "ask your admin for a reset link". After sending: "check your inbox" with resend |
| Login for an AI app | `/login?returnTo=/connect...` | new | 6 | The login page with the app's tile next to the instance logo, "Log in to connect <app>", and "Cancel and go back to <app>" at the bottom; returns to the consent page after password, 2FA or provider login |
| Consent | `/connect?request=` | new | 6 | Standalone, no navigation. The app's tile with where the code goes under it (host or app scheme), "<app> wants access to your recipes", the signed-in account with "Not you?" (signs out, then the login comes back here), Off / Read / Read and write per area with a sentence each (recipes, meal plan, shopping list, household, notifications, profile, share links; instance settings only for admins, off by default), "Access ends" (30 days, 90 days, a year, never), a note that the app chose its own name and where the browser goes back to, Allow access and Cancel |
| Connected | after Allow on `/connect` | new | 6 | "<app> is connected", what it may do per area and when access ends, a link to Settings, Connect an AI; goes back to the app after a moment |
| Connect error | `/connect/error?reason=` | new | 6 | "The app can't connect" with the reason (request expired, MCP turned off, unknown app (remove and add the connector again), redirect address not registered, the app was given another address for the server (names the MCP URL from the settings), a request the server cannot take) and the other reasons the page shows, "Go to my recipes"; never sends the browser to the app |
| Reset password | `/reset-password/:token` | new | 2 | Set a new password from a reset link (emailed or copied by the admin); opens for a signed-in user too |

## Recipes (existing, adjusted)

| Screen | Route (draft) | Status | Phase | Contents |
|---|---|---|---|---|
| Home / my recipes | `/` | change | 3, 5 | Own and saved recipes (saved marked "by <name>"), filter own / saved, labels instead of status. Filter sheet as today (sort: newest, rating, quickest, A to Z; total time; difficulty) with labels instead of status. Cards show your own rating on your recipes and the community rating on others'. The filter button in the search field shows a small dot (and is named "Filter and sort (active)") while a setting of the filter sheet is on; tapping it opens the sheet without focusing or emptying the search. Dragging the list while searching closes the keyboard (Discover too). The whole library is still loaded (filtering is on the device), but only the first 30 cards are drawn, and 30 more each time the end of the list comes near (no button); a new search, filter or sort starts at 30 again, and going back from a recipe draws the same number of cards so the scroll position comes back. Saved recipes that are gone come after the last card |
| Recipe view | `/recipe/:id` | change | 3, 5 | Owner with link to profile, community stars + rate (others see the community average and their own rating; the owner also sees their own separate rating), save / unsave, make an editable copy (the owner can copy their own recipe too, for a variant), "based on …" link on copies, share link (own private recipes), "cooked it" and last cooked (once pressed, the button is hidden for the rest of the local day and the tile shows "Cooked today"; Undo brings it back), amounts converted to the unit preference from Settings (no switch on the page), add to collection, my labels, "no longer available" state with request button. The owner keeps the Edit button next to ⋮; delete asks to type the title, as today. The steps tab shows each step's picture (if it has one) |
| Cook mode | `/recipe/:id/cook` | change | 3 | The "finished" page after the last step is one more swipeable page (swipe or Previous goes back to the last step; the progress bar does not count it); "Cooked it" or "Close" at the end; amounts in the unit preference; shows the step's picture with its text; "keep screen on" toggle stays. The progress bar keeps a small dot between step groups; the dot takes the color of its group's first step: amber once that step is active or done, otherwise the color of a step not started yet. Step progress and chosen servings stay on the device, as today; opened again after the last step was finished, it starts over at the first step |
| Add / edit recipe | `/add-recipe`, `/edit/:id` | change | 3 | Visibility for everyone (Private / Household / Public), photo upload only (no image URL), language (prefilled from the app language), categories, ingredient menu as today (scales with servings, description), image upload to the API; status picker removed (labels are personal now). Each step can have one picture: add, replace or remove it in the step; it stays with its step when steps are reordered. With unsaved changes, leaving asks first, whichever way: close button, back gesture, top navigation, a link, or closing the tab. Ingredient rows, step rows and the groups of both are reordered by dragging a handle at their start (within a list; a row stays in its group); "Move up" and "Move down" stay in the row menu for screen readers. One save button, "Save recipe" in the sticky footer. An ingredient row is amount, unit and name in one line; on a phone narrower than 480 px the name and menu take the first line and amount and unit the second, so a unit like "tablespoon" fits |
| Edit as JSON (and AI import) | "Import" button in the editor header | change | 3 | The editor's JSON view also holds the AI import: "copy AI instructions" (works over plain http too, and says when copying failed), "load file", and the recipe as JSON to edit or replace with an AI answer. Its only action is "Preview recipe": valid JSON goes back to the form with the changes applied (saved from there as usual); invalid JSON stays in the JSON view with the error shown under the field. The add button opens the editor directly (no more choice dialog) |
| Meal plan | `/meal-plan` | change | 5 | Redesign as a calendar: week view (default) and month view; tap a slot to pick, swap, re-roll or clear a recipe (the picker lists the library: own, saved and household recipes; in a household plan your private ones come last, disabled, with a hint); "fill now"; "Add to list" (the top row has three equal buttons as in the design: Rules and Fill now in the secondary style, Add to list as the main one with a cart) with a date range, starting with the shown week from today on or in the month view the selected day, and servings per recipe (starting at each meal's servings); the slot sheet sets a meal's servings and a note, and the note shows under the meal; when shared with a household, the title names it ("Home plan"). Tapping a meal's picture opens the recipe, tapping the row opens the slot sheet; tapping the date range jumps to this week; the week view opens with today's card in view. With "Show past days" off (the default, a plan setting) the week view starts at today and the arrow back stops at the current week; the month view greys out past days and stops at the current month. "Fill now" with nothing to fill points to the rules |
| Meal plan rules | `/meal-plan/rules` | new | 5 | List of rules; create / edit: slots, weekdays, category, label (any member's or only mine), max time, max difficulty, no repeats within N days; preview of how many recipes match |
| Meal plan settings | `/meal-plan/settings` | new | 5 | Meal slots (rename, add, remove, reorder by dragging a handle), how many days ahead to fill, "Show past days" (off by default; for the whole plan, so a household shares it), calendar feed link (copy, renew) |
| Shopping list | `/shopping-list` | change | 3, 5 | Comes from the API, live updates; input for manual items shown in their own group; merged ingredients; servings per recipe adjustable on the list (as today); group titles link to the recipe; clearing or removing shows an undo toast; when shared with a household, the title names it ("Home shopping list"). The servings stepper and its unit sit on a second line under the recipe title in each group header |

## Community

| Screen | Route (draft) | Status | Phase | Contents |
|---|---|---|---|---|
| Discover | `/discover` | new | 5 | Public recipes of all users: search, category filter, sort by rating / newest. A collections icon as the first chip switches between public recipes and public collections (same as on the recipe list). Recipe and collection cards have a save button. Opened from a compass button next to the search on the recipe list; sub-page with back button. Start page for logged-out visitors when the admin allows public browsing |
| Profile | `/u/:username` | new | 5 | Unique, changeable username in the URL (any case leads to it). Avatar, name, @username, bio, public recipes, public collections. Old links by user id move on to the username; an old username after a change is not redirected |
| Collections list | `/collections` | new | 5 | My collections, create new. Shown in the recipe list grid when the collections icon (first chip) is selected. Includes saved collections of others, marked "by <name>" |
| Collection | `/collections/:id` | new | 5 | Name, description, cover, public switch, recipes (own and saved), reorder (the owner drags a handle at the start of a row; "Move up" and "Move down" stay in the row menu), remove. Someone else's public collection is read-only with a save / unsave button |
| Notifications | `/notifications`, opened from the top of Settings | new | 5 | Notifications with unread state and "mark all read", 25 at a time ("Show more" appends the next page, as far back as they go); actions like "make public again" right in the notification. No bell in the header: the unread count shows as a badge on the Settings tab and on the Notifications entry in Settings |

## Account and settings (user)

| Screen | Route (draft) | Status | Phase | Contents |
|---|---|---|---|---|
| Settings | `/settings` | change | 2–6 | Entry point to the sections below: the profile card (the way to the profile settings) and a Notifications entry (unread count) at the top; language select and theme (system / light / dark) stay inline one-tap controls as today; unit preference (original / metric / imperial). Logged out: only a "log in / create account" card, theme and language |
| Profile settings | `/settings/profile` | new | 5 | Display name, username (unique, changeable; the page says that links to the old one stop working), avatar, bio |
| Security | `/settings/security` | new | 2 | Change email (confirmation link to the new address), change password (current, new and confirm; only for accounts with a password), "set a password" for accounts that sign in through a provider only (new and confirm; needs a sign-in within the last 10 minutes; hidden when password login is off), set up / turn off 2FA (QR code and first code; once it is on, the backup codes show in a step of their own with copy, download and "Done", shown once; "generate new backup codes" replaces them), linked OIDC accounts, active sessions with "log out" |
| Email notifications | `/settings/notifications` | new | 5 | Email on/off per notification type, all off by default (only with SMTP; without it, just a notice) |
| Household | `/settings/household` | new | 5 | Create a household, invite members, remove members, hand over management (required before the manager leaves), leave, time zone. Variants: no household yet (create, pending invite), member view (read-only, leave). Invite by searching a username or name (from 2 characters, up to 8 results with avatar, name, @username and Invite, or "Already a member" / "Already invited"; they are notified), by email (only when email is set up on the server, since addresses are not confirmed otherwise) or a one-time link; pending invites name the person and when they were invited |
| Export & import | `/settings/data` | change | 2, 7 | Export my data (JSON); Import: "Import a recipe" opens the recipe editor straight in its JSON view (`/add-recipe?import`), and "Copy AI instructions" |
| Account | `/settings/account` | new | 2, 7 | Delete my account (explains: private recipes deleted, public ones stay as "deleted user"; asks to type the username (any case) before Delete forever is enabled, and for the current password, or for accounts without one a sign-in within the last 10 minutes, else sends to the login page; the last admin cannot delete their account) |
| Shared links | `/settings/shared-links` | new | 5 | My share links for recipes that aren't public, with revoke (no open counts); the calendar feed lives in Meal plan settings |
| API keys | `/settings/api-keys` | new | 6 | "New key" opens a sheet with a name and the same Off / Read / Read and write fields and "Access ends" as a connected AI (admin area for admins in its own section); after creating, the same sheet shows the key once with a copy field and "Done". List: name, permissions per area, last used, revoke (asks first). When the server turns API keys, MCP or webhooks off, their rows in the settings are greyed out with "Turned off on this server" and the pages show only a hint |
| Webhooks | `/settings/webhooks` | new | 6 | "New webhook" opens a sheet with URL and events; after creating, the same sheet shows the signing secret once with a copy field and "Done". List rows show URL, events and the last delivery. A webhook in the list opens an edit sheet (same kind of sheet): URL, events, on/off switch, Save, test button, new secret (replaces the sheet's content with the copy field and "Done"), delete, and recent deliveries with status; asks before deleting or making a new secret |
| Connect an AI (MCP) | `/settings/mcp` | new | 6 | MCP URL ("add this address as a connector in your AI app"), Connected AIs (tile with the app's initial, permissions summary, last used, access end, where it gets its codes and since when; each opens a sheet to change permissions and end date or disconnect, which asks first), setup per client (Claude Desktop and Claude Code need only the URL; Other MCP clients say that this adds a new API key, link to the API keys page, and show an example JSON config and a "Create a key for this client" button that opens a sheet to pick areas and an end date; after creating, the same sheet shows the JSON config holding the key once, with a copy button and "Done"), a link to the API keys page where keys for other clients are managed, and what the assistant can do |

## Admin

| Screen | Route (draft) | Status | Phase | Contents |
|---|---|---|---|---|
| Admin overview | `/admin` | new | 2 | Counts (users, recipes, storage used), app version; update hint later. Links in three cards with section labels: General (instance settings, categories, labels), Moderation (users, invites, reports), System (backups, logs) |
| Users | `/admin/users` | new | 2 | List with search and counts (no access to private recipes); per user: role, ban (with expiry), delete, reset link (mailed to the user with SMTP, shown to copy without), log out everywhere, "mark email as confirmed" for an unconfirmed address |
| Invites | `/admin/invites` | new | 2 | Create invite link (optional email, expiry; invited people always join as regular users), list open invites with expiry, revoke. Creating one is refused while registration is closed; while it is open, an invite is still used up (and its creator notified) when someone signs up with it at its address |
| Instance settings | `/admin/settings` | new | 2 | Instance name, default language (the app language of visitors and accounts that chose none, in place of the browser's), registration mode, logged-out visitors see public content, SMTP status (on/off, host, sender, no credentials) + "send test email" to the admin (disabled without SMTP) |
| Categories | `/categories` → `/admin/categories` | change | 3 | Exists; moves under admin. Sorted by name; about 30 icons and 18 tints or no colour (shown grey); name required (max 40 characters); delete asks for confirmation naming how many recipes use it. Create and edit open in a sheet over the list (as today's dialog), not inline |
| Labels | `/admin/labels` | new | 3 | Create / edit / delete labels: text, color, icon. Labels have no order: they are listed alphabetically here and everywhere else. Create and edit open in a sheet over the list |
| Reports | `/admin/reports` | new | 5 | Open / resolved reports on public content: open, make private, mark as handled, dismiss, suspend owner |
| Backups | `/admin/backups` | new | 7 | "Back up now", list of backups to download, automatic pre-migration copies |
| Logs | `/admin/logs` | new | 7 | Recent server log entries, newest first: search, minimum level, area, time range (last hour, 24 hours (default), 7 days, everything kept), auto-refresh every 10 seconds, download as text or JSON lines; an entry opens to show its details. Secrets are never logged |

## Logged-out visitors

Without an account there is no meal plan, shopping list or add button. If the admin allows public
browsing, the tab bar has only Discover and Settings (log in / create account, theme, language);
otherwise visitors only see the login page and share links. A recipe page (public or shared) shows
visitors a "log in" tile where signed-in people see the rating and "cooked it" tiles.

## Keep from today

Behavior the current app has that the new screens keep, even where the mockups don't draw it:
- Loading skeletons wherever the content can be anticipated (recipe pages, lists, the meal plan week, the shopping list, profiles and collections, forms, admin tiles), error states with "try again", the loading screen messages (spinner screens remain for the app shell, login and sign-up, connect, household join, cooking mode)
- Desktop layouts: top navigation with labelled links and badges, recipe ingredients and steps
  side by side on wide screens, two-column shopping list, dialogs instead of bottom sheets
- Search, filters and sort kept in the URL (reload and back keep them), search debounced
- Scrolling: a page opened by a link starts at the top (so a sub page's back button and title are in view), going back returns to where the page was left (`useScrollRestoration`)
- Recipe editor: Enter adds the next ingredient or step row; local backup with "restore" (only of unsaved changes, per account and per recipe, so an edit only offers that recipe's backup; cleared on sign-out);
  number fields take "." and ","; save waits for photo compression; import result alerts
- Steps tab: current step, ingredient chips with scaled amounts, done / undo, jump to a step,
  reset progress
- Cook mode: swipe and arrow keys, progress bar with gaps between step groups, "you need" box, an ingredients sheet with the whole list at the chosen servings,
  reduced motion, larger text on desktop, wake lock re-acquired when the page is visible again
- Field validation messages, password show / hide, export progress
- Not found, private recipe (with log in) and no-permission pages
- Accessibility labels on icon buttons, chosen colors named in text; the Settings tab reads
  "Settings, N unread"

## Other

| Screen | Route (draft) | Status | Phase | Contents |
|---|---|---|---|---|
| Not found | `*` | same | - | |
| Shared recipe (via link) | `/s/:token` | new | 5 | Looks like the normal recipe page (servings adjustable, step pictures) for people without an account; no labels, no owner rating. Signed-in people get a back button into the app; visitors get a "log in" tile that brings them back to the link |
| Recipe/collection no longer available | in recipe / collection view | new | 5 | Made private: request button + remove from saved. Deleted (or owner's account deleted): only remove from saved. A recipe that was never saved says "not available: deleted or not shared with you" (the API answers 404 for both); it says "deleted" only after a live delete event for it |
| Report | sheet from ⋮ on someone else's recipe, profile or collection | new | 5 | Reason + optional note; the owner doesn't see who reported |
| Join household | sheet from the invite notification | new | 5 | Names the members, explains what is shared, confirm / cancel |
| Error and expired states | in login, invite, reset, share link | new | 2, 5 | Wrong password / lockout, expired or used link, password login off (OIDC only), registration closed, revoked share link |
| Empty states | recipe list, search, Discover, notifications | new | 3, 5 | New user without recipes, search without results, nothing to discover yet, no notifications |
| Banned / account disabled | in login | new | 2 | One notice with the reason (or "no reason given") and the end date (or "no end date"), which the server tells only after the right password was entered; a session that turns out banned shows "ask your admin" instead. No contact button |
| API documentation | `/api/docs` | new | 6 | Generated from OpenAPI |
