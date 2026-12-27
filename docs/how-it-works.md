# How it works

The rules behind the app, for people who use, run or change it: who sees what, what is shared, and what happens to the
data. What each screen does is in [screens.md](screens.md), the settings of the server in
[configuration.md](configuration.md), the API in [api.md](api.md), and why some things are the way they are in
[decisions.md](decisions.md).

- [Overview](#overview)
- [Accounts and sign-in](#accounts-and-sign-in)
- [Admins](#admins)
- [Who can see what](#who-can-see-what)
- [Households](#households)
- [Recipes](#recipes)
- [Copies, saved recipes and share links](#copies-saved-recipes-and-share-links)
- [Collections](#collections)
- [Communities](#communities)
- [Categories and labels](#categories-and-labels)
- [Meal plan](#meal-plan)
- [Shopping list](#shopping-list)
- [Foods and nutrition](#foods-and-nutrition)
- [Pictures](#pictures)
- [Suspended and deleted accounts](#suspended-and-deleted-accounts)
- [Reports](#reports)
- [Notifications](#notifications)
- [Live updates](#live-updates)
- [Data model](#data-model)

## Overview

- One process serves the API (Bun, Hono, Drizzle) and the web app (React): a Docker container, or a systemd service on
  Proxmox and Debian. The app runs at the root of its own domain or subdomain, not below a path.
- All data is in one folder (`/data`, without Docker `/var/lib/risu`): the SQLite database, the pictures as files, the
  backups and the secret that signs sessions. The database is created on the first start, and an update migrates it on the next one, after a safety copy.
- The app can be installed on the home screen. It needs a connection; there is no offline mode.
- There is no usage tracking and no telemetry.
- Other programs can use the [API](api.md) with personal keys, get [webhooks](webhooks.md) and connect over
  [MCP](mcp.md).

## Accounts and sign-in

- The first account becomes the admin: from the setup page, from the configuration, or, with password login off, from
  the first sign-in through a provider.
- An admin sets who may sign up: anyone (open), only people with an invite, or nobody (closed). While it is closed,
  invites do not work either. A sign-in provider with `allow_sign_up` lets people in whatever the setting says.
- An invite works once, until it expires. One made for an email address only fits that address. It never carries a role:
  invited people join as users.
- People sign in with email and password, through a provider (OIDC), or both. Email addresses are private; people see
  each other's display name and username.
- Two-factor codes come from an authenticator app, with single-use backup codes. They protect the password login only: a
  provider is trusted to ask for its own second step.
- 10 wrong passwords for one address within 15 minutes pause its password checks for 15 minutes. A password reset lifts
  it.
- Email (SMTP) is optional. Without it, an admin passes on invite and reset links by hand, and nobody's address can be
  confirmed. An address that is not confirmed does not link a sign-in through a provider to the account by itself
  (people can link it in their settings), and does not take a household invite made for it.
- Deleting the account, changing the email address and unlinking a provider ask for the password, or for a sign-in
  within the last 10 minutes when the account has none.
- Changing or resetting the password ends the other sessions and disconnects connected AIs; API keys stay. "Log out
  everywhere else" ends the other sessions, revokes all API keys and disconnects connected AIs.
- Usernames have 3 to 30 lowercase letters, digits, `_` and `-`, and start with a letter or digit. A few are reserved.
  One can be changed at any time; the old address of the profile then leads nowhere.

## Admins

- There are two roles, admin and user. Admins manage users, invites, reports, categories, labels, foods, the settings of
  the instance, backups and logs.
- Admins see how many recipes somebody has, not the private ones. A backup holds everybody's data, though, and the
  database is not encrypted.
- The last admin cannot be deleted, demoted or suspended, and admins cannot suspend or delete themselves.
- When nobody can sign in any more, the `reset-admin` command in the container helps (see the [README](../README.md)).

## Who can see what

Recipes and collections have one of three visibilities. New ones are private.

| Visibility | Who can open it |
|---|---|
| Private | Only the owner |
| Household | The owner and the members of their household |
| Public | Everyone with an account, and visitors if the admin allows it |

- Only the owner can change something (an admin can make reported content private). Members of a household read each
  other's recipes, label them and copy them.
- One switch of the admin decides whether visitors see public recipes, collections and profiles. Without it, they only
  get the login page and share links.
- What somebody may not open looks the same as what does not exist.
- A share link opens its recipe for whoever has it, whatever the visibility and the switch for visitors say.
- API keys and connected AIs see what their owner sees, limited to the areas they were given.

## Households

- A person is in one household at most. Its members share one meal plan, one shopping list and the pantry basics, see
  each other's Household recipes and collections, and see how often the others cooked a recipe. Private stays private.
- The meal plan, shopping list and pantry basics a person had before are kept, hidden, and come back when they leave.
  The household keeps its own.
- Whoever creates the household manages it: they rename it, invite and remove people, and can hand this over. A manager
  with other members has to hand over before leaving. When the last member leaves, the household is deleted with its
  plan and list.
- People are invited by username, by email (only with SMTP) or with a link. Every invite works once and expires. An
  invite to an address without an account waits for whoever signs up with that address and confirms it. The manager is
  not told whether an address has an account.
- Handing over revokes the invites the old manager had open.
- The meal plan of a household runs on the time zone of its manager.

## Recipes

- A recipe has a language (from the app at first), which decides how its ingredients are read.
- The search of Discover (and of the API) covers title, description, ingredients and category names; a category counts the least.
  The one on the own recipe list runs in the browser and covers title and description.
- Saving sends the version the edit started from. If the recipe changed elsewhere meanwhile, the save is refused, and
  the person chooses to save over it or to drop their changes.
- Each step has a fixed id, so its picture stays with it when steps are moved.
- **Ratings:** everyone but the owner can give a public recipe 1 to 5 stars, without a text. The average counts only
  while the recipe is public; the stars are kept while it is not. The owner's own rating is a separate field that only
  they see.
- **Cooked:** everybody can log that they cooked a recipe they can open. The entries of a household's members count for
  all of them. They feed the meal plan's rule "not cooked in the last days".
- **Units:** each person chooses to see amounts as written (the default), in metric or in imperial units. Spoons,
  counted units ("1 can") and units the app does not know stay as written. An amount that was converted, scaled or added
  up gets the unit that fits its size (1500 g becomes 1.5 kg); any other stays exactly as the author wrote it. Visitors
  see it as written.
- **Import:** a recipe can come from a web page or as JSON, which fill in the editor and save nothing yet, or many at
  once from a file of another app or another Risu server. Those are saved as private.

## Copies, saved recipes and share links

- **Saving** keeps a reference to somebody else's public recipe. It always shows the latest version. When the recipe is
  no longer public, the entry stays, with the last title it had in public, and the person can ask the owner to make it
  public again, once a week. After a delete there is nobody to ask, and the entry can only be removed. Removing it also
  removes the labels the person had put on the recipe.
- **Copying** makes a recipe of one's own, private at first, with its own pictures. It works for public recipes,
  Household ones of the own household and one's own. A copy is independent, but names the original ("based on"); once
  that cannot be opened any more, only its last known title and owner show. A copy of an own recipe takes over the
  origin the recipe had, never the recipe itself, so that a private title does not get out.
- **Share links** are made by the owner, for any of their recipes, and need no account. They can end after a time, and
  the owner can revoke them. 20 can work per recipe at once. The page shows the recipe and the owner's name, but no
  labels and no rating. Opens are not counted. Only the person who made a link gets its address again. A link stops
  working while its owner is suspended.

## Collections

- A collection holds recipes its owner can open: their own, their household's and public ones, 500 at most. Everybody
  sees only those recipes in it that they may open themselves, so a private recipe in a public collection shows to its
  owner only.
- A public collection without any recipe the viewer can open is left out of Discover and the profile. Its owner still
  sees it.
- Somebody else's public collection can be saved. It stays read-only and follows the owner's changes. When it is deleted
  or not public any more, the entry stays as "no longer available".
- Its picture is one the owner chose, else that of its first recipe.

## Communities

- Servers in a community show each other's public recipes in Discover, to people with an account. An admin creates one or
  joins with an invite; nothing is shared before that. When the server joins one, everybody on it gets a
  notification, as their public recipes are seen on other servers from then on. How servers talk to each other is in
  [communities.md](communities.md).
- Only the recipe, the display name of who made it and its average stars reach the other servers. Making a recipe private or
  deleting it takes it off them within about a minute, or an hour when a message gets lost. Copies people made there stay.
- A recipe of another server can be read, cooked, printed, reported and copied. Everything else needs the copy, which is an
  ordinary recipe of one's own.
- Its pictures come through the own server, so the other one does not learn who looks at them.

## Categories and labels

- **Categories** belong to the whole instance. Admins create them; the owner of a recipe assigns them. A category can
  have a share of the day, which the nutrition card uses.
- **Labels** are defined by admins, but put on recipes by each person for themselves: nobody else sees who labelled
  what. Only a household's meal plan rule can count the labels of all members. A person can label their own recipes,
  saved ones and Household ones of their household.
- A new instance starts with a few of both. The ones nobody renamed follow the default language.
- Deleting one removes it from all recipes. A meal plan rule that named it is marked, and matches nothing once all its
  categories or its label are gone, instead of matching everything.

## Meal plan

- The plan belongs to the household, else to the person. Every member can change it.
- A day has slots: breakfast, lunch and dinner at first, up to 8. A slot holds one recipe or a text of one's own, with a
  note and the servings to shop for. Removing a slot removes its meals.
- In a household only recipes that all members can open can be planned, so no private ones.
- **Rules** fill empty slots. A rule says for which slots and weekdays it is and which recipes fit: categories, a label
  (anybody's in the household or only its creator's), the longest total time, the highest difficulty, not planned within
  some days and not cooked within some days. All conditions of a rule have to match. Rules for the same slot add up to
  one pool, and a random recipe of it is taken. A recipe without a time or difficulty never matches a limit for it.
- The pool is what the members share: own recipes (in a household the Household and public ones) and saved ones.
- A new plan gets one rule for each slot that has a category of the same name.
- The server fills the coming days once a day, after midnight in the plan's time zone, as far as "Plan ahead" says (7
  days at first). "Fill" does it at once. What a person planned is never replaced. A slot somebody cleared stays empty
  until somebody presses Fill. "Regenerate" also replaces what rules filled, unless somebody edited or moved it.
- "Use up ingredients" makes filling prefer recipes that share fresh ingredients with the days before.
- "Today" and midnight follow the time zone of the account, in a household the manager's. It is set from the browser at
  the first sign-in, else it is the server's.
- **Calendar feed:** each person has a secret link of their own for calendar apps. It shows the plan they see at the
  moment, a week back and four weeks ahead, without recipes they may not open. A new link ends the old one.

## Shopping list

- The list belongs to the household, else to the person. Changes show on every open device at once.
- A recipe on the list is a snapshot of its ingredients: later changes to the recipe do not reach it. Adding it again
  replaces it, with nothing ticked.
- Adding days of the meal plan adds up a recipe that is planned more than once, or that is on the list already. Meals
  that were counted before are left out, so overlapping days do not count twice. The list keeps knowing them when the
  recipe is removed and put back with undo, and when its servings are updated from the recipe page.
- A servings number set for a recipe while adding days is the total to shop for over those days. Meals of those days
  that are on the list already count towards it with their planned servings, and only the rest is added; when they
  cover the number, nothing is added and the other meals of those days count as on the list too.
- Lines are stored per recipe and only merged on screen: one line per food, added up where the units allow it.
- Everything that is cleared or removed can be undone from the message that says so.

## Foods and nutrition

- Ingredients link to foods of a built-in list, which admins can extend and change. The app finds the food by the name
  of the ingredient; the author can choose another one, or none. A link decides the picture, the aisle on the shopping
  list, the nutrition and what "What can I cook?" finds.
- After a change of the list, all recipes are matched again.
- Nutrition is an estimate. It shows only when at least 80% of the ingredients can be counted, by number and by weight.
- A person's details for their daily needs are visible to nobody else, not even to admins in the app.
- The pantry basics are foods that always count as there. A household shares them.

How matching, the estimate and the search work in detail is in [api.md](api.md#foods).

## Pictures

- Pictures are uploaded, never linked from other sites. The server makes a WebP of its own from every upload and drops
  the metadata, such as the place where a photo was taken.
- They are never served as plain files. The API checks the same permissions as for the recipe or collection, or the
  share link.
- They are files below the images folder:

  ```
  recipes/<recipeId>/cover.webp                 800 px
  recipes/<recipeId>/cover-thumb.webp           320 px, for lists and cards
  recipes/<recipeId>/steps/<stepId>.webp        800 px, one per step
  collections/<collectionId>/cover.webp         800 px, the collection's own picture
  collections/<collectionId>/cover-thumb.webp   320 px
  avatars/<userId>.webp                         256 px
  ```

- A recipe's folder goes with the recipe, so a copy has files of its own.
- The `images` table knows which pictures there are, how large they are and when they changed. That time is the version
  in the address. Browsers and proxies keep a versioned picture for a day at most (proxies only what anyone may load),
  so one that was made private soon drops out of shared caches.
- Pictures are kept whole and only cropped where they are shown. The row of a cover holds which part shows then, in
  percent. It belongs to the file: a new picture starts at the centre, a copied recipe keeps it.
- The code uses the paths above as keys of a small storage interface (`apps/api/src/lib/storage`), so that another
  storage than the disk stays possible.

## Suspended and deleted accounts

**Suspending** ends the sessions at once and blocks signing in, until a date or until an admin lifts it. Meanwhile:

- the public recipes, collections and the profile are hidden from everyone, also as a direct link, and share links and
  the calendar feed do not work
- savers see the recipes as not available, but cannot ask for them, as that would change nothing
- API keys and webhooks pause and work again afterwards; connected AIs have to connect again
- the invites they made as an admin are revoked
- their Household recipes stay readable for the household, and the stars they gave still count

**Deleting** an account cannot be undone. What happens to its data:

| What | Goes where |
|---|---|
| Private recipes | Deleted |
| Household recipes | To the household's manager (or its next one); deleted if nobody else is in the household |
| Public recipes | Stay, by "Deleted user" |
| Collections, own meal plan, own shopping list, ratings, cooked entries, keys, webhooks | Deleted |
| The household's plan and list | Stay with the household |
| The role of the manager | Goes to the member who joined first |

## Reports

- Anyone with an account can report somebody else's public recipe or collection, with a reason and a note. The owner
  does not learn who reported it. The API takes reports about people, too.
- Admins get a notification and can make it private (this also revokes the share links of a recipe), mark it as handled,
  dismiss the report or suspend the owner. An action closes all open reports about the same thing; suspending closes all
  about that person and their content. The reporters hear how it ended.
- A recipe of another server is reported to its admins there. They see the name of the reporting server, not the person, and
  nobody hears how it ended.
- When the owner makes something private that was reported, its reports stay open, and the admin can still suspend the
  owner. Otherwise hiding it for a moment would be a way out. Only deleting it closes them.
- The owner can make public again what an admin made private.

## Notifications

- They tell about: a request to make a recipe public again, an invite to a household, an invite that was accepted, the
  outcome of an own report, a webhook that switched itself off after failures, the server joining a community and, for admins, new reports.
- Each kind can be switched per channel. In the app they are on at first, by email off. Email needs SMTP.
- Read ones are deleted after 180 days.

## Live updates

Open apps hold a connection to the server (server-sent events). It only says what changed, never the content, and the
app loads that again. Everyone hears only about what they may see. After a lost connection the app loads again what it
shows.

## Data model

SQLite in WAL mode, read and written through Drizzle. The tables are in `apps/api/src/db/schema`, one file per topic,
and the migrations in `apps/api/drizzle` run at every start. What helps to know before reading them:

- **Accounts** (`auth.ts`): `user` holds the profile and the preferences. Sessions, linked logins and two-factor data
  are Better Auth's tables. One reserved account, "Deleted user", owns the public recipes of deleted accounts and is
  left out of every list.
- **Recipes** (`recipes.ts`): ingredients and steps are JSON inside the recipe row. Categories, labels per person,
  ratings, cooked entries and pictures have tables of their own. Triggers in the migrations keep the full-text index
  (`recipe_search`) up to date, also when the categories of a recipe or the name of a category change.
- **Meal plans, shopping lists and pantry basics** belong to a user or a household (`owner_type` and `owner_id`). There
  is no foreign key for that, so the code that deletes an account or a household deletes them too.
- **References that outlive what they point at** have no foreign key but a snapshot of the title and owner: saved
  recipes and collections, "based on", planned meals and reports.
- **Secrets:** API keys, invites and the tokens of connected AIs are stored as hashes only. The link of the calendar
  feed is encrypted with the server's secret, and share links are stored readable, so that both can be copied again.
- **Communities** (`communities.ts`): the signed member lists, the servers in them and their recipe lists, with a full-text
  index like that of the own recipes. The lists can be read again at any time; the key pair of the server, a row of the instance
  settings, cannot be replaced.
- **Settings of the instance** are rows in the database. The configuration only gives their first values.
