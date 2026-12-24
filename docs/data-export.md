# Data export and backups

## Personal export

`GET /api/v1/me/export` (signed in, not banned; 5 per 15 minutes per address) returns a zip with everything the user
owns: `export.json` and the pictures as files (WebP), which `export.json` names by their paths in the zip. The shape of
`export.json` is `UserExport` in `packages/shared/src/export.ts`; the paths are listed under "Export and import" in [api.md](api.md).

`formatVersion` is `2`. It counts up when a change could break a reader (a field removed or renamed, a meaning changed);
new fields can appear without a new version, so readers should ignore fields they do not know.

| Field | Content |
|---|---|
| `profile` | The account as `GET /api/v1/me` shows it, including preferences (units, theme, language, time zone, whether nutrition is shown) |
| `avatarFile` | The path of the uploaded avatar in the zip, or null |
| `recipes` | Every recipe the user owns (any visibility) in full, with `coverFile` and `stepPictureFiles` (by step id), the paths of their pictures in the zip, and `coverPosition`, the part of the cover that shows, without what the server works out from its food list (`ingredientFoods` and the nutrition estimate); each ingredient keeps its own `food` |
| `categories` | The categories the exported recipes are in; recipes refer to them by id |
| `labels`, `labelAssignments` | The labels the user used, and which recipe each was put on (own and saved recipes) |
| `cooked` | The user's own "cooked it" entries (id, recipe id, time), not their household's |
| `saved` | References to other people's public recipes the user saved (no content) |
| `shoppingList` | The user's personal list; null if there is none. A household list belongs to the household and is not included |
| `household` | Name and role of the user's household, nothing about the other members |
| `collections` | The user's own collections with their recipe ids in order (other people's recipes as ids only) and `coverFile`, the path of the collection's own picture in the zip, or null when it shows its first recipe's picture, and `coverPosition`, the part of it that shows |
| `savedCollections` | References to other people's collections the user saved: id, name and owner as last seen, whether the user can still open it, and when it was saved (no recipes) |
| `ratings` | The stars the user gave (recipe id, stars, time) |
| `notificationPreferences` | The channels (in-app, email) per notification kind that applies to the user |
| `nutritionProfile` | The daily needs the user set in Settings › Nutrition (formula, year of birth, height in cm, weight in kg, activity, goal as `goalPercent` from -20 to 20, or an own number of kcal) and when they were saved; null if they never set them |
| `notifications` | The user's notifications, newest first |
| `reports` | The reports the user sent, without the moderators' notes |
| `webhooks` | The user's webhooks (address, events, state), without the signing secrets |
| `mealPlan` | The user's own plan: slots, fill rules and planned entries; null if they never opened it. A household plan belongs to the household and is not included |
| `shareLinks` | The user's share links that are not revoked (recipe, when made, when they expire), without the links themselves: whoever holds the file could open the recipes with them. They are not imported |

## Backups (admins)

`POST /api/v1/admin/backups` makes a consistent copy of the database (`VACUUM INTO`, safe while the app is running)
as `<data_dir>/backups/backup-<time>.db`. Only one runs at a time (`409` otherwise), and none while the disk is nearly full (`507 storage_full`). `GET /api/v1/admin/backups` lists
them together with the daily copies (`daily-<time>.db`, see `storage.backups.daily`) and the automatic pre-migration copies (`kind` is `manual`, `daily` or `auto`), `GET /api/v1/admin/backups/:name`
downloads one and `DELETE` removes it. Only files with these names are ever served or deleted.

A backup holds the database only. Uploaded pictures (recipes, steps, collections, avatars) live in `storage.images_dir` and are backed up as files
(for example with `rsync`). Manual backups are kept until an admin deletes them; pre-migration copies are pruned by
`storage.backups.keep` and daily copies by `storage.backups.daily_keep`.
