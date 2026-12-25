# Changelog

All notable changes are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and versions follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

A self-hosted recipe app that runs from one Docker image.

### Added
- A Bun + Hono API with a SQLite database and image files on disk, served together with the web app; configuration
  through an optional `config.yaml` and `RISU_*` environment variables.
- Accounts with email and password, sign-in with OIDC providers, two-factor codes with backup codes, roles
  (admin and user), invites, registration modes, optional SMTP mail, and a `reset-admin` command for lockouts.
- Households that share a shopping list, a meal plan and what they cooked (joining or creating one says first that
  your own plan and list are hidden while you are in it and come back when you leave); public profiles at a unique,
  changeable username (`/u/<username>`).
- Recipes with public, household and private visibility, labels, admin-managed categories, one picture per step,
  "cooked it" history, saved recipes and editable copies, ratings, search and discovery (the best rated first, or the
  best match while searching), and adding a recipe from the link of a website (read from its schema.org data; also an
  API route and an MCP tool). Saving a new recipe again after its answer got lost does not make a second one. My recipes and Discover show a list, or cards when
  chosen above the recipes.
- Selecting several recipes on My recipes (hold one, or the button above the list) to change their collections, categories,
  labels and visibility, put them on the shopping list, export or delete them together, with Undo. The API has a route for
  each that does all or nothing in one request (`/api/v1/recipes/batch/...`). Recipes of a collection can be selected on its
  page too, and collections in the collections view, to change who sees them or to delete them together
  (`/api/v1/collections/batch/...`).
- Step timers in cooking mode: the times a step names (English and German, ranges included) or a time set for the step
  in the editor, several at once, kept through a reload, with a sound when one is up.
- Foods: ingredients link to a food from a built-in list of about 1000 foods (English and German names, aisles, weights
  and nutrition, plus a USDA reference list), matched by their names on their own or chosen in the editor, where the
  ingredient field suggests foods while typing and shows the food's picture; the recipe page takes ingredient pictures
  from the linked food, and TheMealDB, where they come from, is asked for nothing else. Admins add, change, delete and
  restore foods, fill in nutrition from USDA and link names that matched nothing yet (Admin › Foods). A food needs a name in one language only; the others are a row each on its page,
  ready for more languages. The `food` of an ingredient goes through the API, export, import and MCP.
  Matching reads alternatives ("peanuts or walnuts"), slashes, commas, sizes and names without spaces, and the amount
  and unit decide what words like "pepper" or "Koriander" mean. MCP tools list the ingredients that link to no food,
  search foods and link them, and let admins add spellings and foods.
- Nutrition on the recipe page: an estimate per serving (or per piece, or for the whole recipe) from the linked foods,
  shown when most of the recipe is linked and it comes to at least 1 kcal (tens from 100 kcal up, whole kcal below), with
  how many ingredients it is based on. Every built-in food has nutrition
  (USDA, or typical label values where USDA has nothing close), pinches, splashes and heaped spoons are weighed, and a
  little seasoning that cannot be counted does not hold the estimate back. The card starts compact (calories,
  the share of a 2,000 kcal day and what stands out, such as "High protein" or "High salt") and opens to a row per
  nutrient with a bar and the grams; an info sheet explains how the numbers work. Also in the API, share links and MCP
  `get_recipe`.
- Settings › Nutrition: the "Show nutrition" switch, and optional daily needs, worked out from your details (year of
  birth, height, weight and activity with the Mifflin-St Jeor formula, and a goal slider from 20% less to 20% more than
  the day in steps of 10%) or your own number, chosen at the top of the card. They hide with the switch off. With them, recipes compare with your own
  day and suggest how many servings suit you for the recipe's meal: the largest share of the day among its categories
  ("Breakfast: about 660 kcal, 27% of your day"), or a main meal at 35%; above 20 servings the card says "A light
  dish: about 15 kcal a serving" instead. Only you see them; they are in the API
  (`/api/v1/me/nutrition-profile`, the goal as `goalPercent`), the data export and MCP.
- A share of the day per category for the nutrition card, set by admins in the category sheet (Admin › Categories,
  "Share of the day", a whole percent or empty for categories that are not a meal) and shown in the category list. A new
  server starts with Breakfast 25%, Lunch 35%, Dinner 35% and Dessert 10%. "How these numbers work" lists the shares with each category as a chip in its colour. Also in the API
  (`mealShare`), the data export and MCP `list_categories`.
- Shopping list with servings and undo, updated live on every open device; its merged view puts one food on one line
  ("2 onions" and "Zwiebel" together) and sorts the lines by aisle. Tapping an item ticks it; your own ones are
  changed or removed behind their ⋯, the servings of a recipe are behind its ⋯, and what is in the cart is
  folded away.
- A meal plan, shared in a household, that rules can fill on their own, with a private calendar feed (iCal) for
  calendar apps. The add sheet starts with the recipes that fit the rules of the slot ("Fits your rules", also in the
  API and MCP `list_meal_plan_matches`), then suggests up to three that use up fresh ingredients of the days before
  ("Uses what you're buying", with what they share and how much is left to buy); the plan setting "Use up ingredients"
  puts such recipes first and lets filling prefer them. "Fill" is above the days with the rules beside it, and
  a gear opens the plan's settings. Time zones show short with their difference to GMT ("Berlin (GMT+1)") and are found
  by typing a city, a region or "GMT+1"; a household's plan follows the time zone of its manager.
- "What can I cook?": a page that finds recipes for the foods you have, by tapping them, or recipes like ones you
  know. It opens from the recipe list, and from Discover with everyone's public recipes included; a switch behind the
  ⋯ changes that at any time. "Clear selection" there takes back all picks, with an undo. Its button counts the recipes with every tap. The results show what is ready to cook
  first, then what is missing one or two foods, from your own and your household's recipes or everyone's (offered on
  the button when yours have none), and when few or none match the closest others with what they miss; the
  "Pantry basics" (staples such as salt and oil, per household) count as there. A recipe opened from there marks what you have and what is
  missing, and puts only the missing lines on the shopping list.
- "More like this" at the end of every recipe: similar recipes by the ingredients they share (rare ones say more than
  onions), their category and their time. Also as an API endpoint and an MCP tool.
- Collections of recipes that others can save when they are public, with a picture of their own that the owner can
  upload (the first recipe's picture otherwise), and share links that open a recipe without an
  account; their owner can copy a link again later from Settings › Shared links or the recipe's share sheet.
- Reports about recipes, profiles and collections, each from its own page, with a list for admins to act on (dismiss, make private,
  suspend the owner).
- Notifications in the app and, if you turn it on, by email.
- A calm recipe page: time, level, rating and how often it was cooked in one line under the title (tapping the time
  tells preparing and cooking apart), and in cooking mode one button per timer, with the ingredients in the ⋯ menu.
- Messages are one compact row with an icon to undo or go on, and can be swiped away.
- An installable app (PWA) for the home screen.
- Unit conversion (original, metric, imperial) from the account settings.
- Settings as plain rows: You, App (language, theme and units, each chosen in a small sheet) and Your data, an
  "Apps & automations" page for API keys, webhooks and connecting an AI, and Admin and Log out at the end.
  Account & security has a row each for email, password, two-factor, linked sign-ins and devices, with the last three
  on pages of their own. Notification settings open from the gear on the notifications page: an "Emails" switch and
  one list of events with an App and an Email switch each (paused webhooks only show for someone with a webhook).
  The recipe's ⋮ sheet starts with the label chips and lists only the actions you may use, and an admin suspends a
  user from one sheet with the duration and the reason.
- A recipe editor that stays out of the way: ingredients are typed line after line with Enter, or by picking a food and
  a unit from the suggestions, and then stand there as plain rows, each with a sheet for its amount, name, note, food
  and scaling; a step shows only what is set, with
  picture, timer and linked ingredients in its ⋯ menu; language, rating and sources are under "More details". Changes in
  an ingredient's sheet are not lost to a swipe or a tap beside it, deleting a group with rows asks first, and unsaved
  drafts are also backed up when another app covers the page. Icon buttons side by side keep 12 px apart everywhere.
- Admin screens for users, invites and instance settings; backups with a "Back up now" button and downloads, a
  schedule (every few hours, daily, weekly or monthly) set in the app, the version each one is from, and restoring one:
  Risu checks it, backs up the current state, and restarts with it.
- A data export of everything a user owns as one zip with the pictures (recipes, collections, ratings, cooking history,
  meal plan, shopping list, settings, notifications, reports sent, webhooks without their secrets and share links).
- Import from a file: a Risu export (also the older JSON one), recipes as JSON, schema.org recipes, Nextcloud Cookbook,
  Mealie, Tandoor and Paprika. The page shows what is in the file first, lets you choose collections, cooking history
  and the meal plan and shopping list, skips or copies recipes you already have, adds to a collection of the same name
  instead of making it twice, and says what was imported and what was left out. Imported recipes are private. Files up to `storage.max_import_mb` (500 MB by default).
- Personal API keys with scopes for a REST API, webhooks, and a built-in MCP server that lets AI assistants do
  almost everything the web app can, including the admin area for admins. No key can change a role, make a sign-up invite
  or change the instance settings.
- Made for patchy connections: a drop leaves the open page alone, live updates come back by themselves, ticks on the
  shopping list stay while they are saved, reads give up after 30 seconds with "Try again", the recipe list is there at
  once when coming back to it, the app says so when it cannot start, and lists go over the line compressed. An app that
  stays open loads the new version by itself with a change of page after the server was updated. It needs Chrome or Edge
  111, Firefox 128, Safari 16.4 or newer.
- Logging with levels (`server.log_level`) as text or JSON lines, and a Logs page in the admin area that filters,
  refreshes and downloads the kept entries (`server.log_keep_days`, `server.log_keep_entries`).
- The database, its backups and the pictures are readable only by the account the server runs as (files made by an
  earlier build keep their mode: `chmod -R go-rwx` the data folder once). A backup tool on the host that runs as another
  user needs root or that account.
- Old rows clear away daily: expired sessions, and after a while used refresh tokens, closed household invites (90 days)
  and read notifications (180 days).
- Rate limits on sign-in, sign-up and other sensitive routes, and on public content for visitors (120 requests a minute
  per address), with the API key and photo upload limits configurable
  (`auth.rate_limit.*`); every 429 answer says how long to wait (`Retry-After`), and the web app shows it.
- Multi-arch (amd64 and arm64) images on GitHub Container Registry, one per release.
