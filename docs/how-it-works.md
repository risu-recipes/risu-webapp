# How it works

This page describes the rules behind the app for people who use, run or change it: who sees what, what is shared, and
what happens to the data. For server settings see [configuration.md](configuration.md), for the API [api.md](api.md),
and for the reasons behind some choices [decisions.md](decisions.md).

- [Overview](#overview)
- [Accounts and sign-in](#accounts-and-sign-in)
- [Admins](#admins)
- [Who can see what](#who-can-see-what)
- [Households](#households)
- [Recipes](#recipes)
- [Copies, saved recipes and share links](#copies-saved-recipes-and-share-links)
- [Collections](#collections)
- [Communities](#communities)
- [Recipe sources](#recipe-sources)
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
  backups and the secret that signs sessions. The database is created on the first start. After an update, the next
  start makes a safety copy and then migrates it.
- The app can be installed on the home screen. It needs a connection; there is no offline mode.
- There is no usage tracking and no telemetry.
- Other programs can use the [API](api.md) with personal keys, get [webhooks](webhooks.md) and connect over
  [MCP](mcp.md).

## Accounts and sign-in

- The first account becomes the admin. It comes from the setup page or the configuration. With password login off, it
  comes from the first sign-in through a provider.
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
  confirmed. An unconfirmed address does not automatically link a provider sign-in to the account (people can link it in
  their settings), and cannot accept a household invite made for it.
- Deleting the account, changing the email address and unlinking a provider ask for the password, or for a sign-in
  within the last 10 minutes when the account has none.
- Changing or resetting the password ends the other sessions and disconnects connected AIs; API keys stay. "Log out
  everywhere else" ends the other sessions, revokes all API keys and disconnects connected AIs.
- Usernames have 3 to 30 lowercase letters, digits, `_` and `-`, and start with a letter or digit. A few are reserved. A
  username can be changed at any time; the old profile address then stops working.

## Admins

- There are two roles, admin and user. Admins manage users, invites, reports, categories, labels, foods, the settings of
  the instance, backups and logs.
- Admins see how many recipes somebody has, but not the private ones. However, a backup holds everybody's data, and the
  database is not encrypted.
- Admins can turn on AI with an API key of OpenAI, Anthropic or Google Gemini, or with the address of an own server that
  speaks the OpenAI format. They choose the model, who can use it and how many requests each person has per month (in
  the server's time zone), and see how many each person used, but not for what.
- The last admin cannot be deleted, demoted or suspended, and admins cannot suspend or delete themselves.
- If nobody can sign in any more, use the `reset-admin` command in the container (see [self-hosting.md](self-hosting.md#locked-out)).

## Who can see what

Recipes and collections have one of three visibilities. New ones are private.

| Visibility | Who can open it |
|---|---|
| Private | Only the owner |
| Household | The owner and the members of their household |
| Public | Everyone with an account, and visitors if the admin allows it |

- Only the owner can change something (an admin can make reported content private). Members of a household read each
  other's recipes, label them and copy them.
- An admin switch decides whether visitors see public recipes, collections and profiles. When it is off, they only get
  the login page and share links.
- Something you may not open looks the same as something that does not exist.
- A share link opens its recipe for whoever has it, whatever the visibility and the switch for visitors say.
- API keys and connected AIs see what their owner sees, limited to the areas they were given.

## Households

- A person is in one household at most. Members share one meal plan, one shopping list and the pantry basics, see each
  other's Household recipes and collections, how often the others cooked a recipe, and each other's diet and allergies.
  Private stays private.
- The meal plan, shopping list and pantry basics a person had before are kept, hidden, and come back when they leave.
  The household keeps its own.
- Whoever creates the household manages it: they rename it, invite and remove people, and can hand this over. A manager
  with other members has to hand over before leaving. When the last member leaves, the household is deleted with its
  plan and list.
- People are invited by username, by email (only with SMTP) or with a link. Every invite works once and expires. An
  invite to an address without an account waits for whoever signs up with that address and confirms it. The manager is
  not told whether an address has an account.
- Handing over revokes the invites the old manager had open.
- A household's meal plan uses the manager's time zone.

## Recipes

- A recipe has a language, which decides how its ingredients are read. It starts as the app's language.
- Search in Discover (and the API) covers title, description, ingredients and category names; category matches count the
  least. Search on your own recipe list runs in the browser and covers title and description.
- Saving sends the version the edit started from. If the recipe was changed elsewhere in the meantime, the save is
  refused, and the person chooses to overwrite it or to drop their changes.
- Each step has a fixed id, so its picture stays with it when steps are moved.
- **Ratings:** everyone but the owner can give a public recipe 1 to 5 stars, without a text. The average counts only
  while the recipe is public; the stars are kept while it is not. The owner can also rate their recipe, in a separate
  field that only they see.
- **Cooked:** everybody can log that they cooked a recipe they can open. Entries by one household member count for the
  whole household. The meal plan rule "not cooked in the last days" uses them. A recipe from another server or a source
  counts without a copy, too. The cooking history still shows it by its name when its server or source is gone.
- **Units:** each person chooses to see amounts as written (the default), in metric or in imperial units. Spoons,
  counted units ("1 can") and units the app does not know stay as written. An amount that was converted, scaled or added
  up gets the unit that fits its size (1500 g becomes 1.5 kg); any other stays exactly as the author wrote it. Visitors
  see it as written.
- **Import:** a recipe can come from a web page or as JSON. Both only fill in the editor; nothing is saved yet. With AI it
  can also come from photos, a PDF, a text or an idea, and from pages without readable recipe data. The editor then
  also says what the AI had to estimate. Texts and photos go to the provider the admin chose and are not kept by Risu; a
  link whose page has readable recipe data is read without AI. Without a key on the server, the same page gives
  instructions to copy into any AI chat and takes its answer. Many
  recipes can also be imported at once from a file of another app or another Risu server. Those are saved as private.
- **AI chat:** people with AI can ask for a new recipe, find one in their library or have a recipe changed ("Edit with
  AI" in its actions). Nothing changes without a tap: a new recipe is saved from its card or opens in the editor first,
  and changes show the old and the new values first. Somebody else's recipe is only ever saved as a copy. If the recipe
  changed since, saving asks to look at it again. The provider gets the messages, the recipe in question and, when somebody asks for their own recipes,
  titles and facts of those that match. The chat stays on the device and is gone after signing out; the server keeps
  nothing of it.
- **Shopping list, meal plan and cooking in the AI chat:** the chat can read the shopping list, the meal plan and what was
  cooked, and suggest changes: add, change, check off or remove items, put the ingredients of a recipe or of the planned
  meals on the list, plan, move or remove a single meal, and mark a recipe as cooked. Each change is a card that says what
  it does, as the server worked it out, and happens only after a tap. If the list or the plan changed in a way that
  matters since, nothing happens and the card says to ask again. When a meal to plan does not suit everyone in the
  household, its card says what in it does not, such as meat or milk; the AI does not learn this. The chat uses the tools
  of the MCP server, with the rights of the person, and has no others: it cannot delete recipes or touch the household,
  diets, settings or plan rules. The provider gets the lists, planned meals and history the question needs, but no names
  of household members and nothing about their diets and allergies.
- **Filling the plan with AI:** from "Fill" in the meal plan or in the AI chat, for up to 14 days from today. The AI
  chooses among the recipes a rule could pick too, or with "Follow my rules" off among all of them; it invents none. The
  server gives it only recipes that everyone in the plan can see and that suit everyone's diet and allergies, whatever is
  switched off, and checks its answer again. Only a rule that ignores dietary needs is followed as written. The provider
  gets the recipes' titles, times, categories and main ingredients, and the names of meals that stay, but not who eats
  there or what they need. The plan changes only after a tap. Meals somebody changed meanwhile are skipped, and undo
  (for half an hour, until the server restarts) brings back everything that was replaced.

## Copies, saved recipes and share links

- **Saving** keeps a reference to somebody else's public recipe. It always shows the latest version. When the recipe is
  no longer public, the entry stays, with the last title it had in public, and the person can ask the owner to make it
  public again, once a week. After a delete there is nobody to ask, and the entry can only be removed. Removing it also
  removes the labels the person had put on the recipe.
- **Copying** makes a new recipe of your own, private at first, with its own pictures. It works for public recipes,
  Household recipes of your household and your own recipes. A copy is independent, but names the original ("based on").
  If the original can no longer be opened, only its last known title and owner show. A copy of your own recipe keeps
  that recipe's "based on" and never points at the recipe itself, so a private title does not leak.
- **Share links** are made by the owner, for any of their recipes, and need no account. They can end after a time, and
  the owner can revoke them. Each recipe can have 20 working links at once. The page shows the recipe and the owner's
  name, but no labels and no rating. Opens are not counted. Only the person who made a link gets its address again. A
  link stops working while its owner is suspended.

## Collections

- A collection holds up to 500 recipes its owner can open: their own, their household's and public ones. Viewers see
  only the recipes they may open themselves, so a private recipe in a public collection shows only to its owner.
- A public collection without any recipe the viewer can open is left out of Discover and the profile. Its owner still
  sees it.
- Somebody else's public collection can be saved. It stays read-only and follows the owner's changes. When it is deleted
  or not public any more, the entry stays as "no longer available".
- Its picture is the one the owner chose, otherwise that of its first recipe.

## Communities

- Servers in a community show each other's public recipes in Discover to people with an account. An admin creates one or
  joins with an invite; nothing is shared before that. When the server joins one, everybody on it gets a notification,
  because their public recipes are visible on other servers from then on. [communities.md](communities.md) explains how
  servers talk to each other.
- Only the recipe, the display name of who made it and its average stars reach the other servers. Making a recipe private or
  deleting it takes it off them within about a minute, or an hour when a message gets lost. Copies people made there stay.
- A recipe of another server can be read, planned, cooked, printed, reported and copied. Everything else needs a copy,
  which is an ordinary recipe of your own.
- Its pictures are loaded through your server, so the other server does not learn who looks at them.

## Recipe sources

- An admin can bring the recipes of TheMealDB, or of a website that offers them in Risu's format, into Discover for
  everybody with an account. None is set up at first. [recipe-sources.md](recipe-sources.md) has the format.
- The server reads the list once a day and searches its own copy, so a source never learns what somebody types.
- Its recipes can be read, planned, cooked, printed and copied, with a link to the original. Like those of other
  servers, they need a copy for everything else.
- Hiding or removing a source takes its recipes out of Discover. Copies people made stay, and so do planned meals.

## Categories and labels

- **Categories** belong to the whole instance. Admins create them; the owner of a recipe assigns them. A category can
  have a share of the day, which the nutrition card uses.
- **Labels** are defined by admins, but each person puts them on recipes for themselves, and nobody else sees who
  labelled what. Only a household's meal plan rule can count the labels of all members. A person can label their own
  recipes, saved ones and Household recipes of their household.
- A new instance starts with a few categories and labels. Those nobody renamed follow the default language.
- Deleting a category or label removes it from all recipes. A meal plan rule that named it is marked, and matches
  nothing once all its categories or its label are gone, instead of matching everything.

## Meal plan

- The plan belongs to the household, or to the person if they have none. Every member can change it.
- A day has slots: breakfast, lunch and dinner at first, up to 8. A slot holds one recipe or your own text, with a note
  and the servings to shop for. Removing a slot removes its meals.
- In a household only recipes that all members can open can be planned, so no private ones.
- **Rules** fill empty slots. A rule applies to certain slots and weekdays and says which recipes fit: categories, a
  label (anybody's in the household or only its creator's), the longest total time, the highest difficulty, not planned
  within some days and not cooked within some days. All conditions of a rule have to match. Rules for the same slot add
  up to one pool, and one recipe is picked from it at random. A recipe without a time or difficulty never matches a
  limit for it.
- Rules pick from what the members share: own recipes (in a household only the Household and public ones) and saved
  ones. With "Recipes from Discover" on, a rule also picks public recipes nobody saved, from this server, other servers
  and recipe sources. Every recipe has the same chance then.
- **Recipes from other servers and sources** can be planned without saving them. The plan keeps a copy, so the meal can
  still be opened, cooked and shopped for when the server is offline or the source is removed. The copy belongs to the
  plan, not to a person, and goes with the last meal that uses it. "Save a copy" makes it a recipe of your own, which
  rules treat as the same recipe. The data export has these recipes whole, and an import brings them back.
- A recipe that gives no servings is planned by how often it is made: 1× unless somebody changes it.
- Rules leave out what somebody in the plan can't eat (see [Diets and allergies](#diets-and-allergies)). A rule can ask
  for a diet or leave out contents on top of that. It can also ignore what people can't eat, for its own picks only.
- A new plan gets one rule for each slot that has a category of the same name.
- The server fills the coming days once a day, after midnight in the plan's time zone, as far as "Plan ahead" says (7
  days at first). "Fill" does it at once. What a person planned is never replaced. A slot somebody cleared stays empty
  until somebody presses Fill. "Regenerate" also replaces what rules filled, unless somebody edited or moved it.
- "Use up ingredients" makes filling prefer recipes that share fresh ingredients with the days before.
- "Today" and midnight follow the account's time zone, or the manager's in a household. It is taken from the browser at
  the first sign-in; otherwise the server's time zone applies.
- **Calendar feed:** each person has a secret link of their own for calendar apps. It shows the plan they see at the
  moment, a week back and four weeks ahead, without recipes they may not open. A new link ends the old one.

## Shopping list

- The list belongs to the household, or to the person if they have none. Changes show on every open device at once.
- A recipe on the list is a snapshot of its ingredients: later changes to the recipe do not reach it. Adding it again
  replaces it, with nothing ticked.
- Adding days of the meal plan adds up a recipe that is planned more than once, or that is on the list already. Meals
  that were counted before are left out, so overlapping days do not count twice. The list still remembers them after the
  recipe is removed and restored with undo, and after its servings are updated from the recipe page.
- If you set the servings for a recipe while adding days, that is the total to shop for across those days. Meals from
  those days that are already on the list count towards it with their planned servings, and only the rest is added. If
  they already cover the total, nothing is added, and the other meals of those days also count as on the list.
- Lines are stored per recipe and only merged on screen: one line per food, added up where the units allow it.
- Anything cleared or removed can be restored with "Undo" in the message that confirms it.

## Foods and nutrition

- Ingredients link to foods of a built-in list, which admins can extend and change. The app finds the food by the
  ingredient's name; the author can choose another one, or none. The linked food decides the picture, the aisle on the
  shopping list, the nutrition and what "What can I cook?" finds.
- Each food says which allergens and animal products it contains, as the usual product does. A kind of another food (red
  onion) takes this from it unless it says otherwise. Admins see which foods nobody has checked yet.
- After a change of the list, all recipes are matched again.
- Nutrition is an estimate. It shows only when at least 80% of the ingredients can be counted, by number and by weight.
- Nobody else can see the personal details used for daily needs, not even admins in the app.
- Pantry basics are foods that always count as in stock. A household shares them.

### Diets and allergies

- Each person can set a diet (vegetarian, vegan or pescetarian) and what their food must not contain, for allergies or
  things they never eat. Only their household sees this. Somebody who sets nothing eats everything.
- What a recipe contains comes from the names of its ingredients: every food a name mentions counts ("walnut bread" has
  nuts and gluten), and words such as "gluten-free" and "vegan" are taken at their word. "Gluten-free if needed" or
  "dairy or plant-based" promise nothing, and "milk alternative" is not milk.
- An ingredient the food list does not know, or whose food nobody has checked, counts as suitable for everyone.
- A recipe page shows the person who looks at it what in the recipe does not suit them.
- Rules and suggestions leave out recipes that do not suit everybody in the household. Anybody can still plan one by
  hand; the plan then shows what does not suit, and the sheet of the meal says for whom. After somebody changes their
  diet, planned meals stay and are marked the same way.

[api.md](api.md#foods) explains matching, the estimate and the search in detail.

## Pictures

- Pictures are uploaded, never linked from other sites. The server converts every upload to its own WebP and drops the
  metadata, such as where a photo was taken.
- They are never served as plain files. The API checks the same permissions as for the recipe or collection, or the
  share link.
- They are stored as files in the images folder:

  ```
  recipes/<recipeId>/cover.webp                 800 px
  recipes/<recipeId>/cover-thumb.webp           320 px, for lists and cards
  recipes/<recipeId>/steps/<stepId>.webp        800 px, one per step
  collections/<collectionId>/cover.webp         800 px, the collection's own picture
  collections/<collectionId>/cover-thumb.webp   320 px
  avatars/<userId>.webp                         256 px
  ```

- A recipe's folder is deleted with the recipe, so a copy has its own files.
- The `images` table knows which pictures there are, how large they are and when they changed. The change time is used
  as the version in the picture's URL. Browsers and proxies keep a versioned picture for a day at most (proxies only
  what anyone may load), so one that was made private soon drops out of shared caches.
- Pictures are stored whole and only cropped when shown. For each cover, the database row stores which part shows, in
  percent. This position belongs to the file: a new picture starts at the centre, and a copied recipe keeps it.
- The code uses the paths above as keys of a small storage interface (`apps/api/src/lib/storage`), so storage other than
  the local disk stays possible.

## Suspended and deleted accounts

**Suspending** ends the sessions at once and blocks signing in, until a date or until an admin lifts it. Meanwhile:

- the public recipes, collections and profile are hidden from everyone, even by direct link, and share links and the
  calendar feed do not work
- people who saved the recipes see them as not available and cannot request them, as that would change nothing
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
  does not learn who reported it. The API also accepts reports about people.
- Admins get a notification and can make it private (this also revokes the share links of a recipe), mark it as handled,
  dismiss the report or suspend the owner. An action closes all open reports about the same item; suspending closes all
  reports about that person and their content. Reporters are told the outcome.
- A recipe of another server is reported to its admins there. They see the name of the reporting server, not the person,
  and nobody is told the outcome.
- If the owner makes reported content private, its reports stay open, and the admin can still suspend the owner.
  Otherwise hiding it briefly would be a way out. Only deleting it closes the reports.
- The owner can make public again what an admin made private.

## Notifications

- You get notifications about:
  - a request to make a recipe public again
  - an invite to a household
  - an invite that was accepted
  - the outcome of your report
  - a webhook that switched itself off after failures
  - the server joining a community
  - new reports (admins only)
- Each kind can be switched on or off per channel. In-app notifications start on, email starts off. Email needs SMTP.
- Read notifications are deleted after 180 days.

## Live updates

Open apps hold a connection to the server (server-sent events). It only says what changed, never the content, and the
app then reloads that data. Everyone only hears about what they may see. After a lost connection, the app reloads what
it is showing.

## Data model

SQLite in WAL mode, read and written through Drizzle. The tables are in `apps/api/src/db/schema`, one file per topic,
and the migrations in `apps/api/drizzle` run at every start. Useful to know before reading them:

- **Accounts** (`auth.ts`): `user` holds the profile and the preferences. Sessions, linked logins and two-factor data
  are Better Auth's tables. One reserved account, "Deleted user", owns the public recipes of deleted accounts and is
  left out of every list.
- **Diets and allergies** (`dietaryNeeds.ts`) have a row only for people who set something.
- **What recipes contain** and which foods they use (`foods.ts`) is worked out from the ingredients when a recipe is
  saved and again after the food list changes.
- **Recipes** (`recipes.ts`): ingredients and steps are JSON inside the recipe row. Categories, labels per person,
  ratings, cooked entries and pictures have tables of their own. Triggers in the migrations keep the full-text index
  (`recipe_search`) up to date, also when the categories of a recipe or the name of a category change.
- **Meal plans, shopping lists and pantry basics** belong to a user or a household (`owner_type` and `owner_id`). There
  is no foreign key for that, so the code that deletes an account or a household deletes them too.
- **References that outlive what they point at** have no foreign key but a snapshot of the title and owner: saved
  recipes and collections, "based on", planned meals and reports.
- **Planned recipes from elsewhere** (`planned_recipes` in `mealPlan.ts`) hold the whole recipe, once per plan. Entries
  point at it. Cooked entries of such recipes are in `cooked_elsewhere`, by server and recipe id.
- **Secrets:** API keys, invites and the tokens of connected AIs are stored as hashes only. The link of the calendar
  feed is encrypted with the server's secret, and share links are stored readable, so that both can be copied again. The
  key of the AI provider is encrypted the same way and never leaves the API again.
- **AI** (`ai.ts`): who may use it when it is not for everyone, and the number of requests per person and month. The
  provider, model and key are a row of the instance settings. No question or answer is stored.
- **Communities** (`communities.ts`): the signed member lists, the servers in them and their recipe lists, with a
  full-text index like that of the own recipes. The lists can be read again at any time; the server's key pair, a row of
  the instance settings, cannot be replaced.
- **Recipe sources** (`sources.ts`) are stored like servers of a community, under keys that start with `source.`. The
  whole recipes are kept as well, because a source is not asked again when somebody opens one.
- **Settings of the instance** are rows in the database. The configuration only gives their first values.
