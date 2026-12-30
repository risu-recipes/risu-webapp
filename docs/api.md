# REST API

The web app does everything through the REST API under `/api/v1`, and you can use it from your own scripts too. This is
version 1. Within `v1` we only add things (new routes, new optional fields). A breaking change would come as `/api/v2`,
with `v1` kept running for a while.

- **Spec:** `<public_url>/api/v1/openapi.json` (OpenAPI 3.1, public, cached for an hour, `ETag` supported)
- **Docs page:** `<public_url>/api/docs`, a plain HTML list of every route with its parameters, bodies and the scope a key needs.
  It needs no JavaScript and loads nothing from other sites.
- **Compression:** JSON comes as gzip when the request's `Accept-Encoding` takes it (with curl: `--compressed`).
- **Switch off:** `api.docs_enabled: false` (`RISU_API_DOCS_ENABLED=false`) answers 404 on both. The API itself keeps working.

Not in the spec: sign-in (`/api/auth/*`, Better Auth), the live update stream (`/api/v1/live`), the MCP endpoint and the
OAuth endpoints at the root (`/.well-known/*`, `/oauth/*`; see [MCP](mcp.md)).

The spec is generated from the same zod schemas the API validates with, and a test fails when a route is missing from it
(`apps/api/src/lib/openapi/`). Responses whose shape is not spelled out yet show as a plain JSON object.

## Authenticate

A route takes either the session cookie (what the web app uses) or a personal API key. The access tokens of AIs connected
over OAuth (`risu_at_...`) work only at the MCP endpoint (see [MCP](mcp.md#connecting)); REST routes answer them with `401`.

1. In the settings, create an API key. Pick only the scopes the script needs, and set an expiry if it is temporary. A
   user can have up to 50 keys.
2. Copy the secret (`risu_...`). It is shown only once. If you lose it, create a new key.

   A key works until it expires or is revoked. "Log out everywhere else" on the account page (and "Log out everywhere"
   by an admin) revokes all of a user's keys. Changing or resetting the password does not. Webhooks and the calendar
   feed link stay in both cases, except that "Log out everywhere" by an admin also turns the feed off.

   While `api.enabled` is off on the server, every key gets `401`. The public instance info at `/api/v1/instance` says
   `apiEnabled`, `mcpEnabled`, `webhooksEnabled` and `communitiesEnabled`, and the settings grey out or hide what is
   off. There, `publicUrl` is the configured address and `version` is the release the server runs (the one the web app
   shows in its page footer). `demo` is `null`, or on a server in [demo mode](configuration.md#demo-mode) the public
   login as `email` and `password`.
3. Send it as a bearer token:

```sh
curl -H "Authorization: Bearer risu_..." https://recipes.example.com/api/v1/recipes
```

### Scopes

| Scope | Allows |
|---|---|
| `recipes:read` | Reading recipes, collections, saved recipes, the library, discover, what you can cook, similar recipes, what in a recipe does not suit your diet and allergies, images, categories, labels, public profiles and the recipes of other servers in a community and of recipe sources |
| `recipes:write` | Creating, changing and deleting recipes and collections, uploads, ratings, cooked entries, saving, reporting a recipe or collection, copying and reporting a recipe of another server, copying one of a recipe source |
| `share_links:read`, `share_links:write` | Listing your share links, and creating and revoking them. A share link is a public URL, so `recipes:write` does not include it, and a list shows each link's `url` (to copy it again) only to a key that has `share_links:write` as well; with `share_links:read` alone `url` is `null` |
| `shopping_list:read`, `shopping_list:write` | The shopping list and the pantry basics (staples). Putting a recipe on the list (`POST /shopping-list/recipes` and `/recipes/batch`) needs `recipes:read` as well: the answer holds its title and ingredients. Putting the planned recipes on it (`POST /meal-plan/shopping-list`) needs `meal_plan:read` and `recipes:read` as well |
| `meal_plan:read`, `meal_plan:write` | The meal plan (not the calendar feed link, which is a secret). The recipes that fit a slot need `recipes:read` as well. The plan shows whose diet or allergies a recipe does not suit, and title, time, servings and categories of the recipes in it, also of one a key puts there by its id |
| `household:read`, `household:write` | Your household, its members with their diet and allergies, and invites (joining by an invite link stays in the browser) |
| `profile:read`, `profile:write` | Your profile (with your username), avatar, preferences (time zone included, which also decides what today is in the meal plan of a household you manage: the web app sets it from the browser at first sign-in) daily needs for nutrition, diet and allergies, and checking whether a username is free |
| `notifications:read`, `notifications:write` | Your notifications and their settings |
| `admin:read`, `admin:write` | The admin area. Only admins can create keys with these scopes, such keys must have an expiry, and the admin role is checked on every request |

Every operation in the spec names the scope it needs in `x-required-scope`. If it takes more than one, the others are in
`x-also-required-scopes`.

Routes with `null` there are session only. A key is refused on them whatever its scopes (`403 forbidden`):

- sign-in, password and two-factor
- account deletion, the data export and the import from a file
- the calendar feed link, webhooks and key management
- in the admin area: changing a user's role, creating sign-up invites, everything about communities and recipe sources, changing the
  instance settings (reading them takes `admin:read`), password reset links, marking an email as verified, deleting
  users, and everything about backups except the list and the log download

A key without the needed scope gets `403 insufficient_scope`. Public read-only routes (health, instance, shared recipes,
calendar feeds, the spec) need no scope, and `/api/v1/openapi.json` answers to any valid key. `GET /api/v1/me` needs
`profile:read`. The table lives in `apps/api/src/lib/apiKeys/access.ts`, and new route groups stay closed to keys until
they are added there.

### Connected AIs

Session only, for Settings, Connect an AI and the consent page:

- `GET /api/v1/oauth/grants` lists your connections as `{ "apps": [...] }` (client name, scopes, end, last use).
  `PATCH /api/v1/oauth/grants/<id>` takes `{ "scopes": [...], "days": 30 }` (`days` optional, 0 for no end) and answers
  `{ "app": ... }`; `DELETE` disconnects. Admin scopes need the admin role and an end.
- `GET /api/v1/oauth/requests/<id>` names the app waiting on the consent page (404 once expired or used, with
  `mcp_disabled` when MCP is off). `POST .../consent` with `{ "scopes": [...], "days": 365 }` and `POST .../deny` answer the
  address to send the browser back to. Both refuse a request whose `Origin` is not the public URL.

### Live updates

`GET /api/v1/live` is a server-sent event stream that tells open apps what to reload. Its `changed` events carry a
resource name and an id or a version, never content. A key needs at least one read scope and only gets events about what
its scopes can read. A key that can read none of these gets `403`. A session gets every event.

| Resource | Scope | Notes |
|---|---|---|
| `recipe` | `recipes:read` | Carries the recipe `id`, so a client can reload just that recipe. There is no `id` when many changed at once: reload the list then, and `deletedIds` names the ones that were deleted |
| `collection`, `categories`, `labels` | `recipes:read` | |
| `shoppingList` | `shopping_list:read` | |
| `mealPlan` | `meal_plan:read` | |
| `household` | `household:read` | Goes to the whole household when its settings, roles or members change, or the time zone of its manager. Reload the household and the plan |
| `householdMembership` | `household:read` | Goes only to the people who joined or left. Reconnect and start the shopping list over |
| `householdInvites` | `household:read` | |
| `notifications` | `notifications:read` | Includes the unread count |

The topics are chosen when the stream opens, so the server ends it when access changes: when its session or key ends
(signed out, revoked, expired), or the user is banned, deleted, or leaves or is removed from their household. Clients
reconnect and get the topics they may have now.

One user (sessions and keys together) can have 20 streams open. Opening a 21st ends their oldest. The server holds at
most `server.max_live_connections` streams (default 1000) and answers `503 server_busy` to a new one when it is full.

Every stream starts with a `hello` event once it listens. It has:

- the `topics` of the stream
- the `version` of the running build, by which the web app notices an update and reloads itself at the next change of
  page
- `restoredAt`, when a backup last replaced the database, or null. Once it changes, everything loaded before is out of
  date

Nothing sent before the `hello` is replayed, so a client has to reload what it loaded before it, on the first connection
as well as after a reconnect. The web app does that. A `ping` event comes every 25 seconds, so a client can tell a quiet
stream from a dead one and open a new one.

### Logs

Admins read the server's recent log entries (see [configuration](configuration.md#logs) for what is logged and kept):

- `GET /api/v1/admin/logs` lists them newest first, `pageSize` entries at a time (50 by default, at most 200). Filters:
  `level` (exactly that level), `minLevel` (that level and more severe), `area`, `from` and `to` (ISO times with an
  offset, `to` excluded) and `q`, a case-insensitive search in the message and the details. A key with `admin:read` may
  call it.
- `GET /api/v1/admin/logs/download` returns every entry the same filters select, oldest first, as a file: `format=ndjson`
  (the default, one JSON entry per line) or `format=text` (the lines the server prints). Session only, 10 a minute per
  client address.
- `GET /api/v1/admin/logs/download/check` says whether a download would start now, without counting against that limit:
  204, or the `429 rate_limited` the download would answer. The web app asks it before it follows the download link, so
  a refusal shows as a message in the app and not as a failed download in the browser. Session only.

## Household visibility

- Recipes and collections have the visibility `private`, `household` or `public`. A household item is readable by
  the members of the owner's household, read-only for them.
- `GET /recipes?scope=public` is the older way to list public recipes and stays for existing clients; it still returns
  every public recipe, including your own, and no household recipes. The web app uses `/discover` only, and new
  clients should too.
- `GET /library` (needs `recipes:read`) returns `{ recipes, stubs }` in one response. `recipes` holds summaries of your
  own recipes, the Household and Public recipes of your household and the ones you saved (each once, newest first).
  `stubs` stands for saved recipes that are gone or no longer public. The list is not paged or filtered; the web app
  filters and sorts it. It sends an `ETag`; ask again with `If-None-Match` for a `304`. Over MCP, `list_recipes` with
  `scope=all` (own and saved, with stubs) and `scope=household` cover the same.
- `GET /discover` puts the best rated recipes first when no `sort` is sent (community rating, unrated ones last). With
  `q`, the best match comes first (`relevance`). It leaves out the caller's own recipes (they are in the library) and
  also returns the household-visibility recipes of the other members of the caller's household (members only).
- `GET /discover?from=` says whose recipes to list: `here` (the default, this server's), `everywhere`, or the id of a community
  from `GET /communities` for those of its other servers, or the key of a recipe source. See [Communities](#communities)
  and [Recipe sources](#recipe-sources).
- `GET /collections?source=own|saved|household` (default: all three merged). Household collections of other members
  are listed even when empty.
- Labels and copies work on household recipes of other members. Saving a recipe or a collection, reporting and
  community ratings stay public only (saving a non-public collection returns 400).
- The search text `q` of `/recipes` and `/discover` looks at title, description, ingredients and category names, those of other
  servers in a community included. The name of a default category (Breakfast, Lunch, Dinner, Dessert) finds it in every
  language of the app.
- `totalTimeUnder` (seconds) and `difficulty` (`easy`, `medium` or `hard`) narrow `/recipes` and `/discover`. A recipe
  without a time or a difficulty is in none of them.
- The `totalTime` sort puts recipes without a time last.

## Examples

```sh
# Search public recipes, the best match first
curl "https://recipes.example.com/api/v1/discover?q=lasagne"

# Your own recipes, newest first, 20 per page (needs recipes:read)
curl -H "Authorization: Bearer risu_..." \
  "https://recipes.example.com/api/v1/recipes?scope=mine&sort=newest&pageSize=20"

# Create a recipe (needs recipes:write); send the whole recipe, unset fields get defaults
curl -X POST -H "Authorization: Bearer risu_..." -H "Content-Type: application/json" \
  -d '{"title":"Pancakes","language":"en","amountsTo":{"amount":4,"unit":"servings"}}' \
  https://recipes.example.com/api/v1/recipes

# Add a manual item to the shopping list (needs shopping_list:write)
curl -X POST -H "Authorization: Bearer risu_..." -H "Content-Type: application/json" \
  -d '{"name":"Milk","amount":1,"unit":"l"}' \
  https://recipes.example.com/api/v1/shopping-list/items

# A public profile by username (recipe owners carry their username)
curl -H "Authorization: Bearer risu_..." https://recipes.example.com/api/v1/users/by-username/anna/profile

# Upload a cover image: the bytes are the body
curl -X PUT -H "Authorization: Bearer risu_..." -H "Content-Type: image/jpeg" \
  --data-binary @cover.jpg https://recipes.example.com/api/v1/recipes/<id>/cover
```

### Changing a collection

`PATCH /collections/<id>` (owner only, `recipes:write`) takes `name`, `description`, `visibility` and `recipes`, each
only when it changes. `recipes` is `{ "add": [], "remove": [], "order": [] }`. All three are optional lists of recipe
ids, applied in this order:

1. The ids in `remove` are removed.
2. The ids in `add` go in at the end.
3. `order` applies. Ids in it that are not in the collection are skipped, and entries it does not name follow after the
   others, so a change made on another device in the meantime is not lost.

Either all of it is saved or nothing. A recipe in `add` that you cannot open answers `404 recipes_gone`, and more than
500 recipes `409 collection_full`.

### Which part of a cover shows

Pictures are stored whole. Where one is cropped, `coverPosition` says which part shows: `{ "x": 50, "y": 50 }`, in whole
percent from the left and the top, to use as `object-position` in CSS. Recipes (also in lists, in the meal plan and
behind a share link) and collections carry it. It starts at the centre.

`PUT /recipes/<id>/cover/position` and `PUT /collections/<id>/cover/position` (owner only, `recipes:write`) take such an
object and answer the recipe or collection, or `404` if it has no cover of its own. `imageVersion` stays, as the file is
the same. A new upload starts at the centre again, so send the position after the picture.

### Collection pictures

A collection shows the picture of its first recipe until its owner uploads one of its own.

- `PUT /collections/<id>/cover` (owner only, `recipes:write`, counted like other picture uploads) takes the image bytes
  as the body, like a recipe cover: JPEG, PNG, WebP, GIF, AVIF or TIFF up to `storage.max_upload_mb`, stored as WebP at
  800 px with a 320 px thumbnail. It answers the collection.
- `DELETE /collections/<id>/cover` removes the picture again (the first recipe's picture shows instead) and also answers
  the collection. It does nothing when there is no picture.
- On someone else's collection these answer `403` when the caller can open it, else `404`.

A collection carries `hasCover` and `imageVersion`. With `hasCover`, the picture is at
`GET /images/collections/<id>/cover?v=<imageVersion>` and the thumbnail at `.../cover-thumb?v=<imageVersion>`
(`recipes:read`). Whoever may open the collection can read them (visitors too for a public one, when the server shows
public content). Uploading or removing the picture changes the collection's `updatedAt`. Deleting the collection, or the
account, deletes its picture files.

`GET /admin/users` also takes `filter=admins|suspended` (suspended means banned right now; an ended ban does not count).
It adds `"counts": { "all", "admins", "suspended" }` to the list, the numbers for those three filters with the current
`q`.

Paged lists answer `{ "items": [...], "total": 0, "page": 1, "pageSize": 50 }`; pass `page` and `pageSize`. A few short
lists come whole instead:

- `GET /admin/invites` answers `{ "items": [...] }`.
- `GET /admin/backups` answers `{ "backups": [...], "settings": {...}, "timeZone": "Europe/Berlin" }` (`settings` are
  those of the automatic backups, see [Backups](data-export.md#backups-admins)).
- `GET /admin/users/<id>` answers one user in the shape of a list entry (`404 not_found` for an unknown or deleted id;
  `admin:read`).
- The category and label lists (`GET /categories`, `GET /labels`, `GET /admin/categories`) answer a bare array.

A category is `{ "id", "name", "icon", "tint", "mealShare" }`; `GET /admin/categories` adds `recipeCount` and `createdAt`.
`mealShare` is the share of a person's day that one meal of this category makes up, in whole percent (1 to 100), or
`null` for categories that are not a meal. To suggest servings, the web app's nutrition card uses the largest share
among a recipe's categories. A recipe in no category with a share counts as a main meal, 35%.

Admins set it with `POST /admin/categories` (left out, it is `null`) and `PATCH /admin/categories/<id>` (left out, it
stays; `null` clears it). Anything other than a whole number from 1 to 100 or `null` answers `400 validation_failed`. A
new server starts with Breakfast 25, Lunch 35, Dinner 35 and Dessert 10. On an older server, the first start with this
version filled it in once from the category names (breakfast 25, lunch or dinner 35, snack and dessert words 10, other
names `null`).

Send JSON bodies as `application/json` (a missing or `text/*` type is read as JSON too). A body of any other type is not
read, so the request fails validation.

Size limits (`413 payload_too_large`):

- JSON bodies: 1 MB
- `/api/auth/*` bodies: 64 KB
- image uploads: `storage.max_upload_mb`
- the import upload (`POST /api/v1/me/imports`): up to `storage.max_import_mb` (500 MB by default)
- every other body: `storage.max_upload_mb` plus one megabyte

## Export and import

`GET /api/v1/me/export` (session only, 5 per 15 minutes per address) downloads everything you own as a zip, streamed:
`risu-export-<username>-<date>.zip`. It holds `export.json` (`formatVersion: 2`) and the pictures as files:

- `pictures/recipes/<recipe id>/cover.webp`
- `pictures/recipes/<recipe id>/steps/<step id>.webp`
- `pictures/collections/<collection id>/cover.webp`
- `pictures/avatars/<user id>.webp`

In `export.json`, pictures are named by those paths. Each recipe has `coverFile` and `stepPictureFiles` (by step id),
each collection has its own `coverFile` (`null` without one), both with the `coverPosition` of the cover, and
`avatarFile` names the avatar.

Besides these, `export.json` has:

- your profile and preferences
- your recipes, labels and categories (those your recipes use, with their `mealShare`)
- cooked history, saved recipes and collections, ratings, your collections, meal plan and shopping list
- your `notifications`
- the `reports` you sent (without the moderators' notes)
- your `webhooks` (address, events and state, never the signing secret)
- your `shareLinks` (without the links themselves, so whoever holds the file cannot open your recipes with them)
- your `nutritionProfile` (the daily needs below, or `null`)
- your `dietaryNeeds` ([diet and allergies](#diet-and-allergies))

`GET /api/v1/me/export/check` (session only) says whether an export would start now, without counting against that
limit: 204, or the `429 rate_limited` the export would answer. The web app asks it before it follows the export link, so
a refusal shows as a message in the app and not as a failed download in the browser.

The import from a file reads such an export, or recipes from other apps, into your account. It runs in three steps, all
session only:

1. `POST /api/v1/me/imports?name=<file name>` with the file's bytes as the body (`application/octet-stream`; no form
   encoding) uploads it (10 per 15 minutes per user). The server streams it to a folder of its own under the data
   folder, recognizes the format and reads it, but saves nothing yet. It answers `201` with the preview:
   - `id`, `fileName`, `sizeBytes`
   - `format` (one of the ids below)
   - `source` (`name`, and `exportedAt` when the file says so)
   - `counts` (`recipes`, `pictures`, `collections`, `cooked`, `ratings`, `planEntries`, `shoppingItems`)
   - `duplicates` (titles that one of your recipes already has, compared without case) and `duplicateCount`
   - `offers` (which of `collections`, `history` and `planning` the file has)
   - `warnings` (`recipe_unreadable` and `picture_unreadable`, each with a `count`)

   A preview you do not run is thrown away after an hour, or when you upload the next file.
2. `POST /api/v1/me/imports/<id>/run` with `{ "collections": true, "history": true, "planning": false, "duplicates": "skip" }`
   (those are the defaults; `duplicates` is `skip` or `copy`) starts it and answers `202` with the job. Only what the
   file offers can be switched on. `409 import_busy` while another import of yours runs, `409 conflict` when this one
   already ran.
3. `GET /api/v1/me/imports/<id>` answers the job. The web app asks every second. A finished job can be read for an hour.
   It has:
   - `state`: `ready`, `running`, `done` or `failed`
   - `progress`: `recipes` and `pictures`, each `done` of `total`
   - `summary`, when done:
     - `imported`: `recipes`, `pictures`, `collections`, `cooked`, `ratings`, `labels`, `newCategories`, `planEntries`,
       `shoppingItems`
     - `skipped`: `duplicates` by title, `recipes` and `pictures` that could not be read, `categories` and `labels` this
       server lacks, `savedRecipes` and `savedCollections` of other people, and `otherEntries` (other people's recipes
       in your collections, history and ratings)

Only the person who uploaded a file sees or runs its import; for anyone else it is `404`. `GET /api/v1/me/imports`
answers `{ "maxSizeMb": 500, "formats": [...] }`.

What is saved:

- Every recipe, always **private** and owned by you, with its pictures (checked and converted like an upload, each at
  most `storage.max_upload_mb`) and its stars and date when the file has them.
- Categories, matched by name. An admin's import creates the missing ones, with the default icon, no colour and no share
  of the day. Anyone else's import leaves them out and counts them.
- Labels, handled the same way.

Imports do not send `recipe.created` webhooks.

On request:

- Collections: private, with the recipes of the file and those you already had, and their own picture (counted with the
  pictures). A collection whose name one of yours already has gets the recipes added instead of making a second one, and
  keeps its picture. Importing a file again therefore creates no duplicate collections, and only new collections count
  in `imported`.
- The cooking history and stars. Entries for recipes of other servers and sources that are already there are not added
  twice.
- The meal plan and shopping list, which **replace** your personal plan and list. Planned recipes from other servers and sources
  come back whole. Their pictures are not in the file, so they show only where this server knows the source or the other
  server.

Saved references to other people's recipes and collections stay on the old server. Notifications, reports, webhooks and
share links of a Risu export are not imported.

Formats (`format`):

| `format` | What it reads |
|---|---|
| `risu-export` | The zip above |
| `risu-recipes` | One recipe or a list in the editor's JSON format |
| `schema-org` | schema.org `Recipe` JSON-LD in a `.json` file or a saved web page. Pictures there are links and are not fetched |
| `nextcloud` | Nextcloud Cookbook folders downloaded as a zip |
| `mealie` | The zip of one recipe, the bulk recipe export or an admin backup |
| `tandoor` | The default export, a zip of recipe zips |
| `paprika` | `.paprikarecipes`, or one `.paprikarecipe` |

Errors:

- `413 import_too_large`: over `storage.max_import_mb` (the message says the limit).
- `415 unsupported_import`: a file of no known format.
- `422 import_unreadable`: a damaged zip, an entry name that leaves its folder, or a file that unpacks to more than the
  server reads (all zips of one upload together at most 50,000 entries and 4 times `storage.max_import_mb`, at least 2
  GB; one document at most 64 MB; at most 20,000 recipes).
- `409 import_busy`: another upload of yours is still arriving.
- `507 storage_full`: the server's disk is nearly full.

A reverse proxy has its own limit; see [configuration](configuration.md).

`POST /api/v1/recipes/import-url` with `{ "url": "https://..." }` reads a recipe from a web page and returns it without
saving anything (signed-in users; API keys need `recipes:write`; 10 a minute per user). The answer is
`{ "recipe": {...}, "cover": { "contentType", "data" } | null }`:

- `recipe` is in the format of the editor's JSON import (the "AI instructions" format: ingredients and steps in groups,
  times in seconds, `categoryIds` of the instance's categories matched by name, one source with the site name and the
  page address).
- `cover` is the page's picture as base64 (at most 10 MB), or `null` when it has none or it could not be fetched.

Send `recipe` to `POST /api/v1/recipes` to keep it. Only recipes that a page states as schema.org `Recipe` in JSON-LD
are read; nothing is guessed from the page's markup. Every redirect is checked again.

| Error | Status | Cause |
|---|---|---|
| `invalid_url` | 400 | Not an http or https address |
| `blocked_target` | 400 | An address on this machine or the local network, unless `recipes.import_allow_private_targets` is on, or a link-local or metadata address, which is always refused |
| `site_not_found` | 422 | The host name does not resolve |
| `site_refused` | 422 | The site turns away automated requests: 401, 403, 429, 451 or a bot challenge. Many large sites do this for requests from servers |
| `page_not_found` | 422 | 404 or 410 |
| `site_error` | 422 | 5xx |
| `site_timeout` | 422 | No answer within 10 seconds |
| `page_too_large` | 422 | More than 3 MB |
| `not_a_web_page` | 422 | Not an HTML page |
| `unreachable` | 422 | Anything else: the connection failed, more than 4 redirects, another status |
| `no_recipe_found` | 422 | |

#### Import with AI

`GET /api/v1/ai` says what you can do: `{ "available": false }`, or `available: true` with the `provider`, whether its
model reads pictures and PDFs (`readsImages`, `readsPdf`), your `monthlyLimit` and what you `used` of it this month.

`POST /api/v1/ai/import` takes `multipart/form-data` with a `text` (a recipe, a link or an idea, at most 20,000
characters) and any number of `files` (photos and PDFs, at most 10 files and 20 MB together). Nothing is saved. The answer
is like that of `import-url`, plus `estimated`: what the source did not say (`times`, `servings`, `amounts`). When the AI
finds no recipe it is `{ "recipe": null, "reason": "..." }`. It can take minutes, so give your client and proxy time.
A link alone, to a page with readable recipe data, is read without AI and does not count towards the limit.

`POST /api/v1/ai/chat` talks about recipes, the shopping list, the meal plan and cooking. It takes `multipart/form-data` with `chat` as JSON and any number of `files`
for the last message, with the same limits. `chat` has the `messages` so far, oldest first and at most 30, each with a
`role` (`user` or `assistant`) and a `text`; the last one is the user's. Of a very
long talk, the oldest messages are left out, and more than a million characters are refused. Its optional `recipe` is what the talk is about, in
the format of `POST /api/v1/recipes`, and `recipeId` the stored recipe that is. `shownRecipeIds` and `actions` (each with
its `facts` and `isDone`), at most 20 of each, are what came up earlier in the talk. The server keeps nothing of a chat, so
every request brings all of it. The answer has:

- `text`: what the AI says
- `recipe`: null, or a `content` to save yourself. With `isNew: false` it is your `recipe` with changes, and what stayed
  keeps its ids
- `found`: recipes that match what you asked for
- `actions`: changes the AI suggests, such as putting milk on the shopping list. `facts` says what each does: its `tool`
  is the [MCP tool](mcp.md) that does it, and the rest is worked out by the server, not by the AI. `unsuitable` is what a
  recipe to plan contains that somebody in the household does not eat

Nothing is changed yet. `POST /api/v1/ai/actions` with the `input` and `facts` of one of these `actions`, as they came, makes the change and answers 204.
It fails with `ai_action_outdated` when the change would do something else by now than `facts` says, for example because
somebody planned another meal there, and with `not_found` or `conflict` when what it is about is gone or there already. It
asks no AI and does not count as a request.

`POST /api/v1/ai/plan` suggests recipes for the meal plan and plans nothing itself. It takes JSON:

- `days` (1 to 14, from the plan's today) and `slotIds`: the meals to fill
- `followRules`: use the plan's rules. Without them, and in slots no rule applies to, any recipe that suits the diets and
  allergies of everyone in the plan can be picked
- `includeDiscover`: also pick recipes of Discover nobody in the plan has
- `fromScratch`: also suggest something for meals that are planned already
- `messages` (optional): wishes and the talk so far, as in the chat
- `current` (optional): the meals of the last suggestion as `date`, `slotId`, `recipeId` and `serverKey`, to have some changed

The answer has a `text`, the `meals`, each with a `date`, a `slotId`, one to three `options` (recipes, best first) and the
entry it `replaces` (`entryId` and `title`, or null), and how many meals stay `unfilled`. It fails with
`plan_nothing_to_fill` (409) when all these meals are planned and with `plan_no_recipes` (409) when no recipe suits them.
When there are no recipes at all, it is `plan_without_recipes` (409).
Put the picks in the plan with `POST /api/v1/meal-plan/meals`.

You can have two requests to AI running at once; a third is refused with `rate_limited`.

| Error | Status | Cause |
|---|---|---|
| `ai_unavailable` | 409 | No AI is set up, it is off, or it is not for you |
| `ai_limit_reached` | 409 | Your requests of this month are used up |
| `ai_key_refused` | 422 | The provider refuses the key |
| `ai_out_of_credit` | 422 | The provider's account has no credit left |
| `ai_busy` | 422 | The provider is overloaded, also after two more tries |
| `ai_rate_limited` | 422 | The key reached a limit of the provider, such as its requests per minute or day |
| `ai_provider_error` | 422 | The provider has another problem |
| `ai_unreachable` | 422 | No connection, or no answer within 5 minutes |
| `ai_model_refused` | 422 | The model does not exist or does not take this request |
| `ai_failed` | 422 | The answer could not be used |
| `ai_action_outdated` | 409 | What a suggested change is about has changed; ask again |
| `unsupported_image` | 415 | A file is no picture or PDF, or the model cannot read it |
| `image_too_large` | 413 | A photo has too many pixels |

A link in the text can also fail with the errors of `import-url`. Admins set the provider with
`GET`, `PUT` and `DELETE /api/v1/admin/ai` and list its models with `POST /api/v1/admin/ai/models`, both only with a
session. The key is never part of an answer.

Creating a recipe (`POST /api/v1/recipes`, answers `201`) takes an optional `createId` beside the recipe's fields. This
is an id you make up once per new recipe (letters, digits, `-` and `_`, at most 64) and send with every try. If a
response got lost and your earlier try did create the recipe, the answer is `200` with that recipe as it is now: nothing
is created twice and nothing is changed. The id is yours alone (somebody else's recipe with the same one is never found)
and no response shows it.

Replacing a recipe (`PUT /api/v1/recipes/<id>`) takes an optional `baseUpdatedAt` beside the recipe's fields: the
`updatedAt` of the version you read. If the recipe changed since, the answer is `409 recipe_changed` and nothing is saved,
so you do not overwrite someone else's newer edit. Without it, the last save wins. A step sent without an `id` takes the
id of the step at the same place before (unless another step keeps that id), so its picture stays; a step that is gone
takes its picture with it.

A step can carry a `timer` for cooking mode:

- Left out, cooking mode offers a timer for each time the step's text names ("simmer for 10–15 minutes", "1 Stunde und
  20 Minuten"; English and German are read).
- `{ "seconds": 1500 }` sets the step's own time instead.
- `{ "seconds": 600, "maxSeconds": 900 }` sets a range (1 second to 24 hours, `maxSeconds` more than `seconds`).
- `"off"` means no timer, whatever the text says.

Any other value is refused with 400. A recipe read from a web page (`import-url`) has no `timer` on its steps.

### Foods

An ingredient can carry a `food`, the entry of the instance's food list it stands for. It is used for pictures, and
later for merging on the shopping list and nutrition. It can be:

- Left out: the server matches the ingredient's name on its own ("2 red onions, finely chopped" is Red onion). English
  and German names and their other spellings are tried, in the recipe's language first.
- A food id (`"red-onion"`): a food chosen by hand. An id the list does not have (or no longer has) is dropped when the
  recipe is saved, so the ingredient goes back to automatic matching.
- `"none"`: no food, whatever the name says.

Like the step `timer`, the field goes through export, import, the JSON view and MCP as it is.

Automatic matching is careful:

- The longest name wins ("chicken stock" before "chicken").
- Words with more than one meaning ("peppers", "curd") match nothing, unless the amount and unit tell which one is
  meant: "pepper" with no amount or by the pinch or spoon is black pepper, "2 peppers" bell pepper, "1 Bund Koriander"
  cilantro.
- Of alternatives, the first food counts ("peanuts or walnuts", "Butter bzw. Margarine").
- Names joined by a slash link only when they mean one food ("marraqueta/bread", but not "salt/pepper"). "and" and "&"
  link nothing.
- Parentheses, sizes ("1 large onion", "thumb of ginger"), a trailing "light" and hyphens are left out.
- When the part before the first comma matches nothing, the whole name counts ("boneless, skinless chicken breast").
- A name typed without spaces matches as a whole ("coconutmilk").

A recipe read with `GET /recipes/<id>` (and a shared recipe) has `ingredientFoods`: per ingredient id the linked food,
`{ "id", "name", "image", "aisle", "chosen" }`.

- `name` is in the recipe's language.
- `image` is the TheMealDB ingredient name its picture is looked up by.
- `aisle` is the food's aisle (clients show its icon when there is no picture).
- `chosen` says whether the owner picked it.

Ingredients without a food are left out, and the data export leaves the field out (each ingredient keeps its `food`).
When the food list changes, every recipe is matched again: a few seconds after an admin's last change, and once at
startup after an update brings a new built-in list.

It also has `nutrition`, or `null`. This is an estimate from the per-100 g values of the linked foods (USDA FoodData
Central, typical label values for the few foods it has no match for):

`{ "per", "values": { "kcal", "protein", "fat", "saturatedFat", "carbs", "sugar", "fibre", "salt" }, "counted", "total" }`

Which ingredients count:

- Only ingredients with an amount take part ("salt to taste" counts neither way). `total` is their number.
- One is `counted` when its food has nutrition and its weight in grams is known: a weight, a volume through the food's
  density, or pieces through its piece weight (also when the unit is the food's name, "1 Onion"). A pinch or knife tip
  is 0.4 g, a dash 0.6 ml and a splash 10 ml, and "heaped" or "generous" make a unit bigger.
- A small measure that cannot be counted (a pinch, dash, splash, spoon, sprig or leaf, or "to taste", "some" and the
  like) is left out of `total` too, so a little seasoning does not hold the estimate back.

The estimate is given only when at least 80% of those ingredients are counted, they make up at least 80% of the weight
that can be told (an ingredient without a food weighs in only when it is measured by weight, "200 g"), and it comes to
at least 1 kcal (before rounding). Otherwise `nutrition` is `null`.

`per` says what the values are for:

- `serving` when the recipe makes a number of servings (`amountsTo` with a unit such as "servings", "Portionen" or
  "people", or none)
- `unit` for one of what it makes otherwise ("1 of 12 cookies")
- `recipe` for the whole recipe when `amountsTo.amount` is 0

kcal are rounded to tens from 100 kcal up and to whole kcal below (a broth of 4.5 kcal is 5, not 0). Grams are rounded
to one decimal under 10 g and to whole grams above. A value a food does not have counts as 0. The estimate is left out
of the data export, and lists (summaries) do not have it.

### Your daily needs

`GET /api/v1/me/nutrition-profile` answers `{ "profile": ... }`, with `null` when you never set it. `PUT` replaces it
with `{ "formula", "birthYear", "heightCm", "weightKg", "activity", "goalPercent", "ownKcal" }` and answers the same,
and `DELETE` removes it (`204`). The web app compares a serving with this day and suggests how many servings suit you.
Only you can read it (`profile:read` and `profile:write` for keys). It is never in `GET /me`, public profiles, discover
or the admin area, and it goes when the account is deleted.

- `formula`: `female`, `male` or `average`; `birthYear`: adults only, 18 to 110 years old in the current year;
  `heightCm`: 100 to 250 (whole cm); `weightKg`: 30 to 300; `activity`: `sitting`, `light`, `active` or `very`;
  `goalPercent`: `-20`, `-10`, `0`, `10` or `20`, the share of the day to eat less (negative, to lose weight) or more
  (positive, to gain), `0` to keep the weight.
- `ownKcal` (800 to 6000) replaces the calculation and counts as it is: the other fields may then be `null` (a weight
  still sets the protein), and `goalPercent` is not used and saved as `null`.
  Without it, all of them are needed (`400 validation_failed` names each missing field in `issues`, message `required` or `range`).
- The day (`dailyNeeds` in `packages/shared/src/nutrition/dailyNeeds.ts`): resting energy by Mifflin-St Jeor
  (10 × kg + 6.25 × cm − 5 × age + 5 for `male`, − 161 for `female`, − 78 for `average`), times the activity (1.2,
  1.375, 1.55, 1.725) and the goal (1 + `goalPercent` / 100, so 0.8 to 1.2), rounded to tens. Targets: protein 0.8 g per kg (without a weight
  50 g scaled by the day), carbs 260 g, sugar 90 g, fat 70 g and saturated fat 20 g scaled by kcal / 2000, fibre
  30 g, salt 6 g. Without a profile the EU reference day of 2,000 kcal is used.

### Diet and allergies

`GET /api/v1/me/dietary-needs` answers `{ "dietaryNeeds": { "diet", "avoids" } }`. `PUT` replaces them with
`{ "diet", "avoids" }` and answers the same; a field left out goes back to its default (`profile:read` and
`profile:write` for keys).

- `diet` is `vegan`, `vegetarian`, `pescetarian` or `null` (no special diet, the default).
- `avoids` lists [contents](#what-foods-contain) the person must not or does not want to eat, none by default.
- Your household can read them (`dietaryNeeds` of each member in `GET /api/v1/household`). They are never in `GET /me`,
  public profiles or the admin area.
- A recipe read with `GET /recipes/<id>`, also one of another server, has `unsuitable`: the contents in it that do not
  suit you. It is empty for visitors, and lists (summaries) do not have it.
- What a recipe contains is read from the names of its ingredients. One the food list does not know, or whose food has
  `contains: null`, counts as suitable. The other server never learns what you do not eat.

The shopping list (`GET /shopping-list` and the responses to its changes) gives each item its `food`:
`{ "id", "aisle", "names": { "en": { "name", "plural" }, "de": {...} } }` (see [food names](#food-names)), or `null` for
no food. The server works it out from the food list as it is at that moment:

- An item from a recipe follows the ingredient's `food` while the recipe still exists and has the ingredient under the
  same name. Otherwise it is matched by its name in the recipe's language.
- A manual item (and one whose recipe is gone) is matched in the language of the user who asks, or in every language
  when they have none set.

The food is not part of the snapshot: `removed` and the export leave it out. The web app merges the items of one food
into a line, named in the app's language, and sorts the lines by the food's aisle.

`GET /api/v1/foods` (signed in, or a key with `recipes:read`) answers the food names the editor matches and suggests
with:

`{ "foods": [{ "id", "names": { "en": {...}, "de": {...} }, "parent", "image", "aisle", "contains", "uses" }], "ambiguous": { "en": [...], "de": [...] }, "hints": { "en": { "pepper": { "spice": "black-pepper", "count": "bell-pepper" } }, "de": {...} } }`

- Each language has `name`, `plural` and `spellings`.
- `hints` says what an ambiguous word means for a line measured without an amount or by the pinch or spoon (`spice`), by
  the bunch, sprig or handful (`fresh`) or counted (`count`).
- `contains` lists allergens and animal products (see [what foods contain](#what-foods-contain)), or is `null` when the
  food is not checked yet.
- `uses` counts the recipes linked to the food (public ones, and private ones once at least three people use the food).

It sends an `ETag`; ask again with `If-None-Match` for a `304`. As gzip it has about 55 KB instead of 315 KB.

#### What foods contain

`contains` lists the allergens and animal products in a food: `gluten`, `nuts`, `peanuts`, `soy`, `sesame`, `celery`,
`mustard`, `lupin`, `sulphites`, `meat`, `fish`, `crustaceans`, `molluscs`, `milk`, `egg`, `honey` and `otherAnimal` (such as
gelatine or lard).

- An empty list means the food has none of them.
- `null` on a food itself (`food.contains` under `/admin/foods/<id>`) means the same as its broader food, over both levels,
  also when that one is deleted. In lists the value is already worked out, and `null` means nobody has checked the food yet.
- The built-in list says what the usual product is made of, not what it may have traces of.
- For a changed built-in food, `null` or the built-in value keeps following the built-in list, so corrections in an update
  still arrive.

#### Food names

`names` holds what a food is called by language, `{ "en": { "name", "plural", "spellings" }, "de": {...} }`, with at
least one language. A language the food is not translated into is left out, never filled with another language's name,
because names are matched in the language they are in. To show such a food, take its English name, else any other, as
the web app does.

When a body gives a language, its `name` is what counts: an empty one leaves the language out, and a `plural` or
`spellings` without a `name` are refused. A missing `plural` takes the name.

A new language needs three things in `packages/shared/src/foods`, and no migration (a food is one JSON document):

1. its code in `foodLanguages` (`foodLanguage.ts`);
2. a file like `en.ts` with how it writes ingredient names (preparation and filler words, singular forms);
3. its line in `languages.ts`, which the compiler asks for.

The names themselves can follow food by food: in the built-in list (`apps/api/src/lib/foods/data/foods.json`, with the
language's `ambiguous` words and `hints` if it has any) or from an admin, under Admin › Foods. Admins see a row for the
language at every food right away, labelled with the name the browser uses for it.

Admins manage the list under `/api/v1/admin/foods` (`admin:read` to read, `admin:write` to change):

- `GET /admin/foods?q=&filter=all|own|changed|deleted|unchecked&language=&page=&pageSize=` lists foods in the admin's
  language, with `counts` for each filter (`unchecked` has the foods whose `contains` is `null`). Search covers every
  language; `alsoKnownAs` is the name a food was found by when it is not the shown one.
- `GET /admin/foods/<id>` answers `{ "food", "status": "builtIn"|"changed"|"own", "deleted", "builtIn", "parent" }` (`builtIn` is
  the shipped version of a built-in food, to compare with; `parent` is the broader food as a list row, also when it is deleted).
- `POST /admin/foods` adds a food and `PUT /admin/foods/<id>` changes one. The fields are `names` (see [food
  names](#food-names); one language is enough), `parent`, `aisle`, [`contains`](#what-foods-contain), `units`, `density`,
  `nutrition`, `keepsDays`, `source` and `image`.
  - A name or spelling another food already has is refused with `409 food_name_taken`, whose `issues` have the `path` of
    each such name in the body (`["names", "de", "spellings", 0]`).
  - The `parent` must be a food that can be linked (a deleted one stays while it is not changed). A food can be at most
    two levels below another, without cycles.
  - A change to a built-in food is kept when later built-in lists arrive. `POST /admin/foods/<id>/reset` goes back to
    the shipped version.
- `DELETE /admin/foods/<id>` deletes an own food and marks a built-in one deleted (gone from matching and lists).
  `POST /admin/foods/<id>/restore` brings it back.
  - Foods below a deleted own food lose it as their parent. Below a built-in one they keep it, so it comes back whole.
  - Recipes linked to a deleted food go back to automatic matching.
  - Restore and reset answer `409 food_name_taken` when another food has one of the names that would come back.
- `POST /admin/foods/<id>/spellings` with `{ "language", "spelling" }` adds one more spelling; in a language the food has no
  name in, it keeps the name it is shown by there.
- `GET /admin/foods/unmatched` lists ingredient names that matched nothing, most common first, with the number of
  recipes and a suggested food, never recipe titles. Names from private recipes are listed only once at least three
  people use them. `POST /admin/foods/ignored?name=` hides a name and `DELETE` brings it back; the hidden ones come as
  `ignored`. `GET /admin/foods/unmatched/count` answers `{ "count" }`, the number of names in the list, without the
  suggestions.
- `GET /admin/foods/usda?q=` searches the USDA reference list shipped with the server (weights and nutrition per 100 g)
  for "Fill in from USDA".

`GET /api/v1/cooked?from=...&to=...&scope=me|household` lists what was cooked (needs `recipes:read`). `from` is included
and `to` is not. Both are ISO times with offset, at most 62 days apart, so the client decides where its days and months
begin (the web app sends the month in the browser's time zone). `scope=me` (default) is your own entries; `household`
adds those of your current household members.

It answers `{ "scope", "items", "totals": { "meals", "recipes" } }`, latest first. Each item has `id`, `cookedAt`,
`cook` (`userId`, `name`, `username`, `own`), the `title` and the `recipe` as a list summary. Entries of recipes you
cannot read are left out (and not counted), so a household member's private recipe never shows up.

`POST /api/v1/cooked` (`recipes:write`) with `{ "serverKey", "recipeId", "cookedAt" }` logs a recipe of another server or
a source that you cooked without a copy; `serverKey` is the `key` of its `server`. It has to be in Discover or in your
plan, else `404`. The answer is `{ "id", "cookedAt" }`, and `DELETE /api/v1/cooked/:id` takes the entry back. In the
history its `recipe` has a `server`, as in Discover, or is null when Discover no longer has it.

Setting the meal slots (`PUT /api/v1/meal-plan/slots`) takes an optional `baseVersion`: the plan `version` you read. A
list that leaves out a slot (which deletes it with its entries) is refused with `409 plan_changed` when the plan changed
since, because the slot may be one someone else just added. Renames, reorders and new slots go through either way.

`PATCH /api/v1/meal-plan/settings` takes `fillDays` (1 to 28) and/or `useUpIngredients` (boolean, on by default). Both
are returned with the plan, and go through export and import (an export without `useUpIngredients` imports it as on).

With `useUpIngredients` on, filling (now and daily) goes through the days in date order. Among the recipes a rule allows
for a slot, it keeps only those with the best use-up score against what is planned from today up to the day before (see
the score below). Fewest foods to buy breaks ties, and scores that differ only by rounding count as equal. Recipes
planned from today up to the slot's day, including what this fill put there, get no such preference. When none shares
anything, the rule picks as before. Re-rolling one entry stays random.

The plan is answered with its `timezone` and `today` (the date in that zone), which the daily fill, the suggestions and
the calendar feed go by. A personal plan uses the account's time zone (`PATCH /api/v1/me/preferences`). A household's
plan uses that of its manager, named in `household.manager` (`userId`, `displayName`); without a manager it uses the
server's.

A rule only picks recipes that suit the [diet and allergies](#diet-and-allergies) of everyone in the plan. Its own `diet`
and `avoids` come on top. With `ignoreDietaryNeeds: true` only its own two count. An entry has `unsuitableFor`, a list of
`{ "userId", "displayName", "contents" }`: whom the recipe does not suit, and why. It is empty for a pick of a rule that
ignores dietary needs. Planning such a recipe by hand is not refused.

With `includeDiscover: true` a rule also picks recipes from Discover that nobody in the plan saved.

To plan a recipe of another server or a source, send its `server.key` as `serverKey` beside the `recipeId`. The plan then
keeps a copy of it, which stays when the server or source is gone, until no meal uses it. Such an entry has
`recipeId: null` and a `copy`: `{ "id", "server", "recipeId", "myCopyId" }`. That server is
asked first; when you joined or left a household in the meantime, the answer is `409 plan_changed` and nothing is planned.

- `GET /api/v1/meal-plan/recipes/:id` (`meal_plan:read` and `recipes:read`) with the id of the `copy` is the whole recipe. `isInDiscover` is
  false when its server or source is gone or no longer has it.
- `GET /api/v1/meal-plan/recipes/:id/images/cover`, `/cover-thumb` and `/steps/:stepId` are its pictures. They are not kept
  but passed on, so they go with the server or website they are on.
- `POST /api/v1/meal-plan/recipes/:id/copy` (`recipes:write` and `meal_plan:read`) makes a private recipe of your own out of it.

The `servings` of an entry whose recipe gives none (`amountsTo.amount` 0) say how often it is made: 1 unless set.

`POST /api/v1/meal-plan/shopping-list` (`shopping_list:write`, `meal_plan:read` and `recipes:read`) takes
`{ "from", "to", "servings" }` and puts the recipes planned in those days (62 at most) on the shopping list, each scaled
to the servings of its entries. It answers `{ "list", "added", "skipped" }`. An entry is counted once: one that an
earlier call put on the list comes back in `skipped` with the reason `counted`.

`servings` is optional, a list of `{ "recipeId", "servings" }`: the total servings to shop for of that recipe over the
whole range (for a `copy`, `recipeId` is the id of the copy). Entries of the recipe that are already counted stand for
their planned servings (their own, else the recipe's), and only what the number has beyond them is added. If they cover the number, nothing is added, and the other
entries of the recipe in the range are then counted and `skipped` as well. `added` names per recipe the `servings` this
call put on the list and their `amountMultiplier`.

`POST /api/v1/meal-plan/meals` (`meal_plan:write`) puts up to 112 recipes in the plan at once: `meals`, each with `date`,
`slotId`, `recipeId`, a `serverKey` for a recipe from elsewhere, and `replaces`, the entry the slot holds (`entryId` and
`title`) or null for a free one. A meal is skipped when that is no longer so, when somebody in the plan cannot see the recipe, or when a
recipe from elsewhere is gone or turns out not to suit somebody. The answer has the numbers `added` and `skipped` and an
`undoId`. `POST /api/v1/meal-plan/meals/undo` with it brings back what was there before, except where somebody changed an
added meal. It works once, for 30 minutes, for the person who added them, and not after a restart of the server.

`GET /api/v1/meal-plan/matches?date=2026-12-25&slotId=...&limit=5` (`meal_plan:read` and `recipes:read`) answers
`{ "matches": [{ "recipe", "useUp" }], "total" }`: the recipes the plan's rules allow for that slot and day, exactly
what the fill picks from (categories, label, time, difficulty, diets and allergies, no repeats, not cooked
recently), as recipe summaries. One with a `server` is from another server or a source.

- The recipe the slot holds is left out, and so are recipes a member of the household may not read.
- While the plan uses up ingredients, the recipes that share fresh foods with the days before come first, scored as
  below, with `useUp` as `{ "shared", "days", "toBuy" }`.
- The others have `useUp: null` and follow: first those never cooked or planned, then the ones that were longest ago
  (ties are mixed, differently for every slot and day).
- `total` counts all of them, also beyond `limit`. `limit` is 50 unless given, at most 500.
- Without a rule for the slot the list is empty. A slot the plan does not have answers 400.

`GET /api/v1/meal-plan/suggestions?date=2026-12-25` (`meal_plan:read`) answers
`{ "suggestions": [{ "recipe", "shared", "days", "toBuy" }] }`: at most three recipes that use up what the days before
buy. They are recipes the plan may pick (own, saved, household; in a household plan no private recipes, and recipes
another member saved too) that suit everyone's diet and allergies and that you may read, each as a recipe summary like the lists have.

It looks at the recipes planned from today up to the day before `date` (not that day, and nothing for today or earlier;
today is the plan's, in its time zone). A food of such a day counts while it is still fresh on `date`: the days between
are fewer than its `keepsDays` minus one. These do not count:

- foods that keep longer than 30 days
- foods without a keeping time
- staples (and their broader foods, see What can I cook) and water
- small measures

In the response:

- `shared` lists the shared foods, the one that spoils first first.
- `days` has the dates of the planned recipes they come from.
- `toBuy` is how many foods of the recipe are not covered by the staples, by fresh foods of the days before or by their
  foods that keep long (more than 30 days, or no keeping time). A food of the days before that is no longer fresh on
  `date` counts as to buy.

The score: each food of the recipe that shares a fresh food (the same food, or one is a kind of the other) adds 1 + 1 /
days that fresh food has left. Each food of the recipe counts once and each fresh food once, so a recipe with onion does
not score twice when red and white onion were bought. The number of shared foods weighs most, and the fraction only
orders recipes that share as many: one food with a day left scores 2, two foods with ten days left 2.2. `toBuy` breaks
ties. Recipes already planned in those days or on `date` itself are not suggested, nor are ones sharing nothing.
Suggestions and filling use the same rules (`apps/api/src/lib/mealPlan/useUpScore.ts`).

### What can I cook

`GET /api/v1/cook?foods=egg,spinach&scope=mine|everyone` (`recipes:read`) finds recipes for the foods you have (food
ids, at most 50). `scope=mine` (the default) searches your library: your recipes, your household's and the ones you
saved. `everyone` adds public recipes of active accounts. Admins see nothing more.

It answers `{ "ready", "almost", "twoMissing", "closest" }`, each a list of
`{ "recipe": <summary>, "uses": [foodIds], "missing": [foodIds] }`, most foods used first, at most 100 per group:

- `ready` misses nothing.
- `almost` misses one food.
- `twoMissing` misses two.
- `closest` is only filled when the three groups above hold fewer than 5 together. It adds the recipes that use at least
  one of your foods and miss the fewest others (then the most foods used, then by title), up to 10 recipes in all.

Recipes missing more than two, or using none of your foods, are otherwise left out.

Which lines count: only ingredients linked to a food. Lines of a teaspoon or less (a teaspoon, a pinch, a dash, a
splash, a knife tip, drops, "to taste", "some") and lines without an amount do not count. Tablespoons, sprigs and leaves
do, as cream and fresh herbs are what gets used up. A food counts when one of its lines does.

A food counts as there when:

- you named it,
- it belongs to one you named or the other way round (baby spinach and spinach), or
- it is one of the pantry basics: water, a staple that is that food, or a staple that is a kind of it (sea salt stands
  for salt, never salt for sea salt).

Families reach over every level, and a deleted food in between is skipped (dark brown sugar stays a kind of sugar when
brown sugar is deleted).

`GET /api/v1/cook/suggestions` (`recipes:read`) answers `{ "foodIds" }`: the foods to offer for a search, without the
staples. What your library uses most comes first, then what the public recipes use, at most 8 of each group (vegetables,
frozen ones and fruit; eggs, meat, fish and tofu; dairy; everything else). Recipes follow the same reader rules as the
search (for example, no public recipes of a banned household member).

### Similar recipes

`GET /api/v1/cook/similar?recipes=<id>,<id>&scope=everyone|mine&limit=50` (`recipes:read`) finds the recipes most like
one or more others (at most 20). It answers
`{ "picked": [<summary>], "matches": [{ "recipe": <summary>, "shares": [foodIds] }] }`, most similar first, at most
`limit` (1 to 50, 50 by default), without the picked ones.

- `shares` names up to 4 foods of the recipe that a picked one uses too, the most telling first. Of a food and its kind
  (onion, red onion) only one is named. It is empty when only the kind of dish and the time match.
- `scope=everyone` (the default) searches your library and the public recipes of active accounts, `mine` only your
  library.
- Ids of recipes you cannot read are ignored the same way as ids that do not exist: they are missing in `picked`, and
  with no readable one left the lists are empty.
- Visitors get it with public recipes only, while the instance shows public content (`401` otherwise, and for
  `scope=mine`).

How similar two recipes are (`apps/api/src/lib/cook/similarity.ts`), from 0 to 1:

- **Foods, up to 0.7:** the foods both use against all foods of both. Foods count as in the search above (linked, not a
  small measure, no staples; a food matches its kinds and the food it is a kind of). Each has a weight by how many of the
  recipes in reach use it (your library and the public ones, whatever the `scope`, so a recipe is as similar in one as in
  the other), so miso says much more than onions or garlic.
- **Category, up to 0.25:** the rarest category both are in. One that many recipes are in (dinner) adds little.
- **Time, up to 0.05:** the same total time, falling to nothing at half or twice of it.

A recipe needs 0.25 to be listed: a good part of its foods, or a rare category and about the same time. With several
picked recipes the best comparison counts, plus a tenth of the others (0.1 at most).

`GET /api/v1/staples` answers `{ "foodIds", "household" }`: the pantry basics, which count as available in every search.
While you are in a household you get its list, shared by its members (`household: true`), otherwise your own. Until
someone changes it, the list is salt, black pepper, olive oil, butter, flour and sugar. `PUT /api/v1/staples` with
`{ "foodIds" }` (at most 200) replaces it and answers the same; ids the food list does not have are dropped. Keys need
`shopping_list:read` and `shopping_list:write`. The list goes with the account, or with the household when it is
deleted.

`POST /api/v1/shopping-list/recipes` takes an optional `ingredientIds` (1 to 300 ids of the recipe's ingredients). Only
those lines go on the list, as "Add 2 missing to the shopping list" does. An id that is not a line of the recipe that
can go on the list answers 400 `validation_failed` and changes nothing.

- When the recipe already has a group on the list, only the chosen lines it does not hold yet are added. The group keeps
  its lines, ticks, servings and plan entries. Otherwise a new group holds just the chosen lines.
- A group that does not hold all of the recipe's lines gets the rest when the recipe is later added in full or merged
  from the meal plan. The group's `partial` says so, and it goes through undo (`removed`) and the data export and
  import.
- A group has one servings multiplier, so a merge from the meal plan scales every line of it, also the lines that were
  at home for the first add.

Without `ingredientIds` an add replaces the recipe's earlier group as before; the new group still knows the planned
meals the earlier one counted. A group in `removed` names those meals as `planEntryIds`: send `removed` back as it came,
and the meal plan does not add them a second time after an undo.

### Many recipes at once

These change up to 5000 recipes in one request and one transaction. When one of them is gone or not open to you, the
answer is `404 recipes_gone`. When you may not change one of them, it is `403`. In both cases nothing happens to any of
them. Other devices get one live event, not one per recipe. All need `recipes:write`, except `read`, which needs
`recipes:read`.

| Route below `/api/v1/recipes/batch` | Body | Of which recipes |
|---|---|---|
| `POST /read` | `recipeIds` | All you can open; answers `{ "items" }`, whole recipes |
| `POST /labels` | `add`, `remove`: lists of `{ "id", "recipeIds" }` | All you may label |
| `POST /categories` | the same | Your own |
| `POST /collections` | the same, and `create`: new private ones, `{ "name", "recipeIds" }` | All you can open, into your own collections |
| `POST /visibility` | `changes`: `{ "visibility", "recipeIds" }` | Your own |
| `POST /delete` | `recipeIds` | Your own are deleted for good (`deleted`), saved ones of other people only leave your saved ones (`unsaved`) |

`labels`, `categories` and `collections` answer `{ "added", "removed" }` in the form of the request, naming only what
really changed. To undo, send `removed` as `add` and `added` as `remove`. A recipe that had the category before keeps
it, and `positions` puts a recipe back in its place in the collection. `collections` also answers the new ones as
`created`. `visibility` answers `before`, which undoes it when sent as `changes`.

A collection that would hold more than 500 recipes answers `409 collection_full`, also when a single recipe is added.
`GET /api/v1/collections/contents` lists your own collections with the `recipeIds` in them.

Collections have two such routes, for up to 1000 at once and with `recipes:write`. When one is gone or not open to you,
they answer `404 collections_gone` and change nothing.

- `POST /api/v1/collections/batch/visibility` takes `changes`: `{ "visibility", "collectionIds" }` for your own
  collections and answers `before`, which undoes it.
- `POST /api/v1/collections/batch/delete` takes `collectionIds`: your own are deleted for good (`deleted`), other
  people's only leave your saved ones (`unsaved`), also those that are gone or private by now.

`POST /api/v1/shopping-list/recipes/batch` (`shopping_list:write` and `recipes:read`) puts up to 500 recipes on the
shopping list, in the servings each is written for. Unlike adding one recipe again, a recipe already on the list stays
as it is, with its ticks and servings; one that is there with only some of its lines gets the others. The answer is
`{ "list", "added" }`; send `added` to `POST /api/v1/shopping-list/recipes/batch/undo` to take exactly that off again.

### Communities

Recipes of other servers in the [communities](communities.md) this one is in. They need an account: visitors get `401`, and
`from` changes nothing for them. All of it answers `404` while `communities.enabled` is off.

- In `GET /discover`, an item with a `server` (`key` and `name`) is a recipe of another server. It has an `ownerName`
  instead of an owner, the average `stars` it has there, and picture addresses that lead through this server. Without a
  `server` it is an ordinary recipe summary. Clients that do not send `from` never get one.
- `myCopyId` on a recipe of another server, and on every whole recipe (`GET /recipes/:id`), is your own copy of it, the newest
  one; `null` when you have none.
- `GET /communities` lists the communities with their other servers (`recipes:read`).
- `GET /communities/servers/:key/recipes/:id` asks the other server for the whole recipe. Only recipes in the list of
  Discover work, others are a `404`.
- `POST …/copy` makes a private recipe of your own out of it, with its pictures (`recipes:write`, `201` with the recipe).
- `POST …/report` with `reason` and an optional `note` goes to the admins of the other server (`recipes:write`).
- When the other server does not answer, these are `502 server_unreachable`; when it runs a version this one does not
  understand, `502 server_needs_update`.

`/api/v1/peer` is where the servers talk to each other. It is not for scripts: its requests are signed by a server, it takes
neither keys nor sessions, and it changes with the format.

### Recipe sources

Recipes from outside Risu that an admin brought into Discover; see [recipe sources](recipe-sources.md). They need an account.

- `GET /sources` lists the ones shown (`recipes:read`). `GET /discover?from=<key>` lists the recipes of one, and
  `from=everywhere` includes them all.
- Their recipes look like those of other servers: in `GET /discover` they have a `server`, whose `key` starts with `source.`.
- `GET /sources/:key/recipes/:id` is the whole recipe. `originalUrl` is its page at the source, or `null`.
- `POST …/copy` makes a private recipe of your own out of it, with its pictures (`recipes:write`, `201` with the recipe).
- Session only, for admins: `GET` and `POST /admin/sources`, `POST /admin/sources/preview` (what an address offers, without
  adding it), and `GET`, `PATCH` and `DELETE /admin/sources/:key`. The API key is never sent back, only `hasApiKey`.

## Errors

Every error of `/api/v1` has the same shape:

```json
{ "error": "validation_failed", "message": "The request is not valid", "issues": [{ "path": ["title"], "message": "Too small" }] }
```

Decide on `error`, not on `message` (which is in English and meant for people). The status codes are the usual ones: 400
or 422 for a bad request, 401, 403, 404, 409, 429, 500.

General codes: `not_found`, `unauthorized`, `forbidden`, `conflict`, `validation_failed`, `rate_limited`, `internal`,
`insufficient_scope`.

There are also codes for specific causes the web app reacts to:

| Area | Codes |
|---|---|
| Accounts and households | `email_not_configured`, `email_failed`, `wrong_password`, `reauth_required`, `last_admin`, `already_in_household`, `manager_must_hand_over`, `own_account`, `email_not_verified`, `username_taken`, `registration_closed` |
| Recipes, sharing and pictures | `recipe_not_shared`, `unsupported_image`, `image_too_large`, `share_link_limit`, `recipe_changed`, `recipes_gone`, `collections_gone`, `collection_full`, `plan_changed` |
| Other servers and communities | `server_unreachable`, `server_needs_update` (both `502`), `community_invite_invalid`, `already_in_community`, `community_admin_changing`, `community_full`, `community_needs_https`, `community_unknown`, `address_not_reachable` |
| Recipe sources | `source_unreachable`, `source_unreadable` (both `502`), `source_key_refused`, `source_exists` |
| MCP | `mcp_disabled` |
| Import from a file | `unsupported_import`, `import_unreadable`, `import_too_large`, `import_busy`, `storage_full` (`507`, also for a backup) |
| Restoring a backup | `backup_newer`, `backup_unreadable`, `backup_without_admin` (`422`) |
| Live stream | `server_busy` (`503`) |
| Recipe import from a link | `invalid_url`, `blocked_target`, `site_not_found`, `site_refused`, `page_not_found`, `site_error`, `site_timeout`, `page_too_large`, `not_a_web_page`, `unreachable`, `no_recipe_found` |
| AI | `ai_unavailable`, `ai_limit_reached`, `ai_key_refused`, `ai_out_of_credit`, `ai_busy`, `ai_rate_limited`, `ai_provider_error`, `ai_unreachable`, `ai_model_refused`, `ai_failed` |

## Rate limits

Every API key (and every AI connection at the MCP endpoint) is limited to 120 requests per 60 seconds by default
(`auth.rate_limit.api_key_per_minute`, when `auth.rate_limit.enabled` is on). Over the limit you get `429 rate_limited`
and a `Retry-After` header (seconds).

On top of that, visitors get 120 requests per minute and address for all routes with public content together (Discover,
recipes, collections, profiles, similar recipes, categories and labels). Pictures are not counted, and neither are
requests with a session or an API key.

Sensitive routes have their own limits.

Per client address:

- sign-in, sign-up, 2FA codes and password resets
- the setup route, invite and username checks
- the data export and account deletion
- shared recipe pages and calendar feeds
- the admin log download (10 a minute)

Per user:

- reports, "make public" requests, copies of recipes of other servers (20 a minute)
- checking the address, looking at an invite and joining for communities (20 a minute together)
- reading a recipe source: looking at, adding or changing one (20 a minute)
- picture uploads (30 per 10 minutes by default, `auth.rate_limit.uploads_per_10_minutes`)
- the webhook test button (10 a minute)
- the recipe import from a link (10 a minute)
- requests to AI (10 a minute), and an admin's tests of an AI provider (20 a minute)
- making and restoring backups (5 per 15 minutes together, also refused ones)
- the import from a file (10 uploads per 15 minutes)

Per household:

- household invites (20 per day)

Other limits:

- Invalid or expired API keys and OAuth access tokens together: 20 per minute per address
- `/oauth/authorize` and the OAuth token endpoint: 30 per minute
- client registration: 20 per hour

Every `429` carries a `Retry-After` header: the seconds until the limit's window ends. Sign-in routes under `/api/auth`
send it too, and repeat it as `retryAfter` in the JSON body. This includes the password lockout (`PASSWORD_LOCKED`), the
reset mail limit (`RESET_MAIL_LIMIT`) and the limit of 3 verification mails an hour per address (`VERIFY_MAIL_LIMIT`).

`GET /api/v1/me` returns `emailVerified`; "Send link again" is Better Auth's `POST /api/auth/send-verification-email`
(only with SMTP).

Switch limiting off with `auth.rate_limit.enabled: false`. Behind a reverse proxy set `server.trusted_proxies` (see
[configuration](configuration.md)).
