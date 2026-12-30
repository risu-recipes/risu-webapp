# Data export and backups

## Personal export

`GET /api/v1/me/export` (signed in, not banned; 5 per 15 minutes per address) returns a zip with everything the user
owns: `export.json` and the pictures as files (WebP), which `export.json` names by their paths in the zip. The shape of
`export.json` is `UserExport` in `packages/shared/src/export.ts`; the paths are listed under "Export and import" in [api.md](api.md).

`formatVersion` is `2`. It goes up when a change could break a reader (a field removed or renamed, a meaning changed).
New fields can appear without a new version, so readers should ignore fields they do not know.

| Field | Content |
|---|---|
| `profile` | The account as `GET /api/v1/me` shows it, including preferences (units, theme, language, time zone, whether nutrition is shown) |
| `avatarFile` | The path of the uploaded avatar in the zip, or null |
| `recipes` | Every recipe the user owns (any visibility) in full, with `coverFile` and `stepPictureFiles` (by step id), the paths of their pictures in the zip, and `coverPosition`, the part of the cover that shows. What the server works out from its food list (`ingredientFoods`, the nutrition estimate and what does not suit the user) is left out; each ingredient keeps its own `food` |
| `categories` | The categories the exported recipes are in; recipes refer to them by id |
| `labels`, `labelAssignments` | The labels the user used, and which recipe each was put on (own and saved recipes) |
| `cooked` | The user's own "cooked it" entries (id, recipe id, time), not their household's |
| `cookedElsewhere` | The same for recipes of other servers and sources that were cooked without a copy (`serverKey`, recipe id there, title, time) |
| `saved` | References to other people's public recipes the user saved (no content) |
| `shoppingList` | The user's personal list; null if there is none. A household list belongs to the household and is not included |
| `household` | Name and role of the user's household, nothing about the other members |
| `collections` | The user's own collections with their recipe ids in order (other people's recipes as ids only) and `coverFile`, the path of the collection's own picture in the zip, or null when it shows its first recipe's picture, and `coverPosition`, the part of it that shows |
| `savedCollections` | References to other people's collections the user saved: id, name and owner as last seen, whether the user can still open it, and when it was saved (no recipes) |
| `ratings` | The stars the user gave (recipe id, stars, time) |
| `notificationPreferences` | The channels (in-app, email) per notification kind that applies to the user |
| `nutritionProfile` | The daily needs the user set in Settings › Nutrition (formula, year of birth, height in cm, weight in kg, activity, goal as `goalPercent` from -20 to 20, or an own number of kcal) and when they were saved; null if they never set them |
| `dietaryNeeds` | The user's diet (null for none) and what their food must not contain, from Settings › Diet & allergies |
| `notifications` | The user's notifications, newest first |
| `reports` | The reports the user sent, without the moderators' notes |
| `webhooks` | The user's webhooks (address, events, state), without the signing secrets |
| `mealPlan` | The user's own plan: slots, fill rules and planned entries, with the whole recipe (`copy`, without pictures) for one from another server or a source; null if they never opened it. A household plan belongs to the household and is not included |
| `shareLinks` | The user's share links that are not revoked (recipe, when made, when they expire), without the links themselves: whoever holds the file could open the recipes with them. They are not imported |

## Backups (admins)

`POST /api/v1/admin/backups` makes a consistent copy of the database (`VACUUM INTO`, safe while the app is running) in
`<data_dir>/backups`. Only one runs at a time (`409` otherwise), and none while the disk is nearly full
(`507 storage_full`). `GET /api/v1/admin/backups` lists them, `GET /api/v1/admin/backups/:name` downloads one and `DELETE`
removes it. Only files with these names are ever served, restored or deleted:

| `kind` | File | Made | Kept |
|---|---|---|---|
| `manual` | `backup-<time>_<version>.db` | with "Back up now" | until an admin deletes it |
| `scheduled` | `scheduled-<time>_<version>.db` | by the schedule | the newest `scheduledKeep` |
| `auto` | `pre-migration-<time>-v<n>_<version>.db` | before an update changes the database | the newest `updateKeep` |
| `restore` | `pre-restore-<time>_<version>.db` | before a backup is restored | until an admin deletes it |

`version` is the version of Risu whose data the backup holds. For a copy made before an update, that is the old version.
It is `null` when the version is not known.

`PATCH /api/v1/admin/backups/settings` changes any of `scheduled`, `schedule`, `scheduledKeep`, `beforeUpdate` and
`updateKeep`. Until the first change, `storage.backups.*` from the [configuration](configuration.md#storage) applies. The
`schedule` is one of these, with the time in the server's time zone (`server.timezone`, the `timeZone` of the answer):

```json
{ "every": "hours", "hours": 6, "time": "03:00" }
{ "every": "day", "time": "03:00" }
{ "every": "week", "weekdays": [1, 4], "time": "03:00" }
{ "every": "month", "day": 31, "time": "03:00" }
```

`hours` is 2, 4, 6, 8 or 12, `weekdays` go from 1 for Monday to 7 for Sunday, and a `day` that a month does not have
means its last one. A changed schedule starts with its next run.

`POST /api/v1/admin/backups/:name/restore` goes back to a backup. It first checks a copy of the backup and migrates that
copy to the current version. A backup that is damaged, from a newer version or without an active admin is refused with
`422` before anything changes. Otherwise it answers with `202` and the backup, and the server restarts in place:

1. It lets requests in progress finish.
2. It copies the current state (`pre-restore-...`).
3. It starts with the restored database. If the copy in step 2 cannot be made, it logs why and starts with the current
   database again.

After a restore:

- Everyone is signed out and connected AIs have to be connected again.
- Password reset links sent before the restore stop working.
- Webhook deliveries that were waiting when the backup was made are not sent again.
- The backup settings and schedule stay as they are now, since they belong to the folder.
- Everything else is as it was at the time of the backup, including passwords, API keys, share links and the log.

A backup holds the database only. Uploaded pictures (recipes, steps, collections, avatars) live in `storage.images_dir`
and are backed up as files (for example with `rsync`). After a restore, pictures added since the backup are no longer
shown. Their files stay, so they are back if you return to the state from before the restore. Pictures deleted since
the backup are gone. If a picture was replaced since the backup, the new one is shown.
