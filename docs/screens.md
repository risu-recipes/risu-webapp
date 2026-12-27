# Screens

What each screen does that it does not show by itself: who sees it, when something is hidden, off or asked, what happens
on failure, what is remembered and what is live. Texts and layout are in the app, the rules behind the data in
[how-it-works.md](how-it-works.md). Change it here when a screen changes one of these rules.

- [Everywhere](#everywhere)
- [Recipes](#recipes): list, recipe page, editor, import
- [Cooking](#cooking)
- [What can I cook?](#what-can-i-cook)
- [Discover, collections and people](#discover-collections-and-people)
- [Meal plan](#meal-plan)
- [Shopping list](#shopping-list)
- [Settings](#settings)
- [Admin](#admin)
- [Sign-in](#sign-in)
- [Shared pages and special states](#shared-pages-and-special-states)

## Everywhere

- While the server has no account, every address leads to `/setup`.
- Visitors (no account) reach the login pages and share links. If the admin shows public content, also Discover, public
  recipes, collections and profiles, and the settings for language and theme; `/` then leads to Discover. Anything else
  leads to the login, which returns to the address afterwards.
- `/admin` leads everybody but admins to the start page.
- Search, filters, sort and tabs of the recipe list, Discover, the recipe page, "What can I cook?", the cooking history
  and the admin lists of users and foods are in the address, so a reload and going back keep them.
- A page opened by a link starts at the top; going back returns to where it was left. A list with "Show more"
  (Discover, a profile) is then as long as it was.
- What failed to load says so and offers to try again.
- A message at the top of the screen goes by itself, or is swiped away up or to a side. Swiping it away does not undo
  anything. Its time stops while a finger or the mouse is on it.
- The picture of an ingredient is that of its food; a food without one shows the icon of its aisle, and an ingredient
  without a food a neutral icon.
- After an update of the server, the app of an account reloads by itself at the next change of page. It waits for a later
  one when that is the editor, while a message is on screen, something is still being sent or somebody already types, and
  when the server does not answer. For anybody, a page whose
  old code is gone reloads the app once.
- Number fields take "." and "," as the decimal separator.
- An account's language, theme and units go with it to every device. Without a language of its own, or one chosen on the
  device, the server's default applies, not the browser's.
- Signing out deletes drafts, step progress, timers and "cooked today" marks from the device. The list or cards choice,
  the shopping list's view and the language stay. When a session ends in another way (it expired), the same account finds
  its steps and timers again, and another one that signs in starts without them.
- A page that is a form (a rule of the meal plan, a food, the server's settings, the profile, the daily needs) asks
  before it is left with unsaved changes, as the editor does.
- When loading the app takes long, the first screen says so; "could not start" is only for code that failed.

## Recipes

### Recipe list

`/`

- Shows the own recipes, those the household shares and the saved ones. Saved recipes that are gone come last, as
  placeholders, unless a filter is on.
- The whole library is loaded at once, and filtered and sorted on the device. When a recipe changes on another device,
  only that one is loaded again.
- 30 recipes are drawn at first, and 30 more near the end of the list.
- The search covers title and description. Several categories narrow the list, several labels widen it. The time and
  difficulty filters leave out recipes that do not say theirs.
- List or cards is one choice for this list and Discover, kept on the device; a list at first.
- Holding a recipe selects it and starts selecting several, and so does the button beside the one for list or cards, with
  nothing selected yet. Signed-in people only. See below.
- With no recipes at all, Discover is offered only if it has something, and "Invite your family" only to an admin who is
  the only user.

**Selecting several recipes** (long press, or the button above the list):

- A tap selects or deselects instead of opening. The search makes room for the count, the tab bar for the actions; the
  filter stays. What it hides stays selected and counts. "Select all" takes everything the filter shows, also what is not
  drawn yet; "Select none" clears everything.
- ×, Escape, the back button and an action that worked end it. It is an entry of its own in the history; after a reload it
  goes on with nothing selected. When an action fails the selection stays.
- Saved recipes that are gone are not shown meanwhile, as nothing can be done with them.
- Collections, Categories and Labels: a tick means all of the recipes have it, a dash only some. Nothing is saved before
  "Apply", new collections included, and recipes that are not tapped on stay as they are.
- Categories and visibility are for the own recipes among the selected ones, and off without any. Labels leave out
  the household's public recipes that are not saved. The sheet says so when it is about fewer than selected.
- Delete deletes the own recipes and takes other people's off the saved ones. With no own one among them it says "Remove
  from saved" instead. The household's recipes stay; with only those selected it is off.
- The shopping list takes up to 500 recipes at once, each in its own servings; one that is on it already keeps its ticks
  and servings.
- The export is one JSON file: a recipe like the export on its page, or a list of several. Others' recipes are in it too.
- Deleting asks first. Others' saved recipes only leave the saved ones, the household's stay.
- The message afterwards has "Undo", which puts back exactly what was there, except after an export or deleting.

### Recipe page

`/recipe/:id`, with `?tab=steps` and `?have=` (see [What can I cook?](#what-can-i-cook))

- The rating is the own one on own recipes and the average on others' public ones, here and in the lists.
- "Cooked 4×" shows from the first time on and counts the household. Only own entries can be deleted.
- The bookmark is there on others' public recipes, and on saved ones that are no longer public but still readable. It
  opens the sheet that saves the recipe and puts it into collections; every tick applies at once.
- Stars can be given to others' public recipes only; the same star again takes them back.
- "Based on" shows to the owner of a copy only, and links to the original while that can be opened.
- The ⋯ sheet has the daily actions as tiles, then the labels in one line, then rows. It lists only what the person may
  do:
  - everyone signed in: the tiles "Cooked it", "Plan" and "Collect", and print
  - the owner: the tile "Share" (share links), copy, export as JSON, visibility, delete (asks first)
  - on others' recipes: a copy of public and Household ones ("Open your copy" too once there is one), and "Report" on public ones; "Remove
    from saved" on saved ones, which can be undone while the recipe is public
  - labels: on own, saved and Household recipes, each in its own colour, whether it is on or off
- Visitors have a print button instead of the sheet, and a tile that leads to the login.
- "Cooked it" can be undone from its message, and is off for an hour after it was used on this device.
- "Plan" says which meal it replaces. In a household a private recipe is refused.
- The cart button is off while the list holds the recipe with the same servings; with other servings it updates the
  list.
- Servings and the steps that are done are kept on the device. Amounts follow the person's unit setting.

**Nutrition** (under the ingredients):

- It shows only when the server has an estimate ([when](api.md#foods)), and not to people who turned it off. It is
  closed on every visit, and the servings chosen do not change it.
- It compares one serving, or one piece of what the recipe makes, with 2,000 kcal, or with the person's own day once
  their daily needs are set. Without a number of servings it is for the whole recipe and shows grams only.
- "High" always means more than 30% of the reference day, also with daily needs of one's own; protein and fibre have
  limits of their own.
- With daily needs it suggests servings for the meal. The share of the day is the largest among the recipe's categories,
  35% without one. Servings are rounded to halves. When it would take more than 20, it calls the dish light instead.
- The explanation lists the share per category only to people who may read the categories: signed in, or visitors while
  public content is on.

**Print** (⋯, or Ctrl+P with the same result):

- It has a light layout of its own, with the servings chosen on the page, without photo, rating and empty values.
- Ingredients stand beside the method if all of it fits on one page, else above it. No row or step is split between
  pages.
- The paper is guessed from the browser's language: Letter for the US, Canada, Mexico and the Philippines, else A4. Page
  numbers and the running head appear in Chromium only.

**More like this:** up to 8 similar recipes at the end of the page. They load only when it comes near the screen, and
the row stays away when there are none or loading fails. "See all" needs an account.

### Recipe that cannot be opened

`/recipe/:id`

- A saved one can be removed. Unless it was deleted, its owner's account is gone or its owner is suspended, the person
  can ask to make it public again.
- One that was never saved says "not available", for deleted and not shared alike, or "deleted" when that happens while
  the page is open. Visitors are offered the login.

### Editor

`/add-recipe`, `/edit/:id`

- Only the owner can edit; others get a page that says so.
- Leaving with unsaved changes asks first, whichever way: back, a link, or closing the tab. Text in an open sheet
  counts.
- **Saving** waits for pictures that are still being made smaller. Problems are listed at the top and marked in their
  row; the closed "More details" opens when it has one.
- When the recipe was changed elsewhere meanwhile, the person chooses to save over it, to drop their version, or to go
  on editing.
- "Adjust" on the picture chooses the part of it that shows: drag it in its frame, or use the arrow keys. A small preview
  shows how it looks in lists, and the rest of the form is dimmed meanwhile. Done keeps it, Cancel goes back; it is saved
  with the form, also when Save is pressed in between. A new picture starts centred.
- When a picture cannot be uploaded, the recipe is saved all the same, and a message says so.
- Saving a new recipe again after the answer got lost does not create it twice.
- **Backups** of unsaved drafts are kept on the device, per account and recipe, the newest five: when the editor or the
  page closes and when another app covers it. "Restore recipe" appears only while a backup would change the form.
  Restoring keeps the current language and visibility. A restored draft of a saved recipe is an edit of the version it
  was started from: when the recipe was saved elsewhere since, saving asks as above. When the recipe was deleted
  meanwhile, its draft can go on as a new recipe. Saving removes the backup that was restored, and every backup of
  the saved recipe.
- Difficulty is stored as 1, 3 or 5. A 2 or 4 from an import shows as Easy or Hard and stays until another level is
  picked.

**Groups:** the only group shows no heading until it has a name, and cannot be deleted. While it has none, "Add group"
first offers to name it. Deleting a group with rows asks.

**Ingredients:**

- They are typed in a line at the end of their group. Enter goes on from name to amount to unit and then to a new line,
  so the phone's keyboard stays open. Picking a food or a unit goes on the same way.
- What stands in the line belongs to the recipe at once. When the focus leaves it, a filled line becomes a row and a
  blank one goes.
- Changes in the sheet of a row apply with Save. Swiping it away with changes asks; Cancel does not.
- Rows are moved with a handle, by touch, mouse or keyboard, and stay in their group.
- Any text is allowed as a unit; the list only suggests.

**Food of an ingredient:**

- Suggestions come only while typing. None is chosen by itself: Enter keeps the typed text. A name that links to no food
  is a little grey.
- Picking one completes the words typed; when more was typed it only links the food and keeps the text.
- A food chosen by hand, or "No food", stays while the name still names it. Then the ingredient goes back to automatic
  matching. "Match automatically" shows only after a choice by hand.
- "Add as new food" shows to admins when nothing fits, and opens in a new tab.

**Steps:**

- Timers come from the times in the text ("10–15 minutes", "1 1/2 hours", "1h30", "2:30 minutes") and follow it while typing. A step can have its own time (24 hours at most) or
  none.
- Enter in the last step adds the next one.

### Import a recipe

"Import recipe" in the editor, or `/add-recipe?import`

- Nothing is saved until "Save recipe": a web page, an AI answer, a file or JSON only fills in the form.
- From a web page, the picture becomes the cover. On failure the reason stands under the link, which stays.
- With an AI chat: "Copy instructions", then "Paste answer", which takes the JSON out of the answer and goes straight to
  the form. Where the browser does not let the app read the clipboard (it was refused, or the server is on plain http),
  an empty field opens to paste into.
- "Edit as JSON" shows the recipe of the form as text. An answer or a file that cannot be read opens there too, with
  what is wrong. Photo and visibility stay as they are.
- Going back leads from the text to the import, which keeps the JSON until another answer or file takes its place, and
  from there to the form, which drops it. A web page that is still being read then is ignored.
  Opened as a page, the import leaves the editor instead and asks first when JSON was changed.

## Cooking

`/recipe/:id/cook`

- It opens at the step where it was left. After the last step was finished, it starts over, unless a timer of that
  session still runs: then it opens on the finished page.

- The screen stays on, unless that is turned off in the ⋯ (on again at the next visit). The switch is missing where the
  browser cannot do it.
- "Cooked it" logs the recipe. Without an account, and on shared recipes, there is only "Close".
- Leaving goes back to the recipe's page with the steps open, like the back gesture: the recipe is in the browser's
  history once.

**Timers:**

- Each time a step names gets a button; a range starts at its shorter end. A step whose timer is off offers none. The ⋯
  starts one of any length.
- They are kept on the device with the time they end, so a reload or a sleeping phone loses nothing. One that ended
  while the page was gone is shown, but does not ring.
- One that is up rings for about a minute. A range then offers the rest of it.
- Leaving while a timer runs, is paused or rings asks first, and stops them. When logging "Cooked it" fails, they go on.
- A timer whose step was deleted meanwhile is dropped.

## What can I cook?

### Picker

`/what-can-i-cook`

- Signed in only. Opened from the recipe list it searches the own library, from Discover everyone's recipes. The switch
  for that is in the ⋯ and applies to both tabs and to the results.
- The tab, all picks, the switch and the search are in the address. Picking does not add to the history, so back leaves
  the page.
- The foods offered are the ones the recipes use most, without the pantry basics. The search finds every other food.
- 50 foods or 20 recipes at most. Nothing moves while tapping, and what is tapped away stays to be tapped again.
- The button counts along and keeps the last count until the new one is there. When the own library has no match, it
  offers everyone's, and then the closest recipes; it is off only when there is nothing at all. When counting fails, it
  opens the results, which offer to try again. It counts again once the device is online.
- Foods and recipes in the address that do not exist or cannot be read are not counted.
- "Clear selection" clears the open tab and can be undone.

### Results

`/what-can-i-cook/results`

- Foods: first recipes that need nothing more, then those that miss one, then two. With fewer than five, the closest
  others fill up to ten. How they and similar recipes are found is in [api.md](api.md#what-can-i-cook).
- Without picks, or when none of them exists any more, the address leads to the picker.
- While a changed search loads, the last results stay, faded.
- A recipe opened from here (`?have=`) shows what is there and what is missing, counted as foods, not as lines. "Add
  missing" puts all lines of the missing foods on the shopping list, into the group of the recipe if it is there
  already. Lines without a food or with a small measure are not marked.

### Pantry basics

Sheet from the ⋯

- They are saved once, when the sheet closes; Cancel drops the changes. When saving fails, closing again leaves without
  saving.

## Discover, collections and people

### Discover

`/discover`

- Public recipes of all others, plus the Household recipes of the own household. Never the own ones.
- Sorted by rating at first, unrated ones last, and by the best match while searching, unless another order is chosen
  (newest or quickest).
  It can be filtered by one category, total time (under 30 minutes or 1 hour), difficulty and language, and in a community by
  where the recipes are from: everywhere (at first), this server or one community. A recipe without a time or a
  difficulty is in none of those filters.
- The search looks at title, description, ingredients and category names, so a category that only another server has can
  still be found. The names of the default categories work in every language of the app.
- A recipe of another server names that server and has a button that saves a copy instead of the bookmark. Once the person
  has a copy, the button shows a tick and opens it.
- The bookmark is only on others' public recipes and opens the same sheet as on the recipe page. On collections it saves
  at once.

### Recipe of another server

`/communities/:key/recipe/:id`, `/communities/:key/recipe/:id/cook`

- Reading, servings, steps, cooking mode, print and nutrition work as on the own server. The stars are those it has there and
  cannot be given here. Planning, the shopping list, labels and collections need a copy.
- "Save a copy" stays on the page; the message leads to the copy. From then on the button opens the copy, the newest one
  when there are several, until it is deleted. Another copy is made in the ⋯ sheet.
- When the other server does not answer, the page says so. A list in Discover still works then.
- "Report" says that the admins of the other server get it, without the name of the person.

### Collections

`/?view=collections` (`/collections` leads there)

- The own ones, the saved ones and those of the household. The Household filter shows only when somebody shares one. The
  search and filter are not kept.
- "New collection" is offered only to somebody without any of their own: on the empty page, or below "Mine" when there are
  only saved ones. Everybody else makes one where a recipe goes into it: "Collect" on a recipe, or Collections
  for selected recipes.
- Several can be selected like recipes (above), with a long press or the button beside the count. Visibility is for the own ones and has
  "Undo". Delete asks first and has none: the own ones are deleted (their recipes stay), other people's only leave the saved
  ones, also those that are gone, and the household's stay.

### Collection

`/collections/:id`

- Everybody sees only the recipes in it they may open. The owner also sees how many are no longer available, and can
  remove those.
- The page is for reading. The owner adds recipes here (own, household and saved ones) and changes everything else in
  edit mode, behind the pencil. A private recipe in a collection that others can see says that only the owner sees it
  there.
- The ⋯ has "Select recipes", for the owner "Delete collection" (it asks, and the recipes stay), and for others "Report"
  on a public one.
- Others can save a public one with the button at the top. Once it is saved, the line with the owner says so and the ⋯
  has "Remove from saved", which can be undone while the collection is public. One that is gone can be removed from the
  saved ones here.
- Signed-in people can select several of its recipes, with a long press or from the ⋯, to change their collections or
  put them on the shopping list. The owner can also remove them; "Undo" puts each back in its place.

### Edit a collection

`/collections/:id/edit`

- Only the owner gets here. It has the picture, name, description, who can see it, and the recipes with a handle to
  move and a × to take out each. A picture of its own can be adjusted like that of a recipe.
- Nothing changes until "Save", which saves everything at once. Leaving with changes asks first.
- What was added or removed elsewhere meanwhile is kept: Save only sends what was changed here.

### Profile

`/u/:username`

- Collections stay away when there are none or loading them failed. At most 24 show.
- Upper and lower case do not matter in the address. An old username leads to "Not found".
- Signed-in people can report somebody else's profile from the ⋯.

### Notifications

`/notifications`

- Accepting an invite explains first what is shared.

## Meal plan

### Plan

`/meal-plan`

- The household's plan, else the own one, as a list of days or as a month. The button beside the title switches between
  them; the choice is kept with the account, so each person has their own on every device. It is live. Which day is today
  comes from the time zone of the plan, not from the device.
- The list starts today and has no end: more days load on scrolling down. A dashed line with the dates marks where a
  week starts, and "Today" leads back up.
- The month is a calendar with a dot per planned meal, and the meals of the picked day below it. It is the way to look
  back: past days show what was planned, and nothing in them can be changed. No meal can be moved to one.
- Going back from a recipe shows the same days of the list, or the same month and day, again. A page left open overnight
  moves on to the new day by itself.
- The picture of a meal opens the recipe, the rest of the row a sheet with servings, note, swap, move, clear and, for
  meals of a rule, "Re-roll". Servings that are not changed follow the recipe. Moving to a slot that is taken swaps the
  two.
- A recipe that is gone keeps its title in the plan.

**Fill** fills the empty slots of the coming days, as many as "Plan ahead" says, or of what is left of the month shown,
also cleared ones. "Regenerate" also replaces what rules filled, unless it was changed or moved. Without rules it leads
to making one. When nothing was filled, the message leads to the rules.

**Add a recipe:**

- It lists the whole library, or takes a text. In a household, private recipes are listed last and cannot be picked.
- Above, "Fits your rules": what the rules allow for this slot and day, without the recipe it holds. With "Use up
  ingredients" on, those that share fresh foods with the days before come first, then the ones cooked or planned longest
  ago.
- Below, "Uses what you're buying": up to three more recipes that share fresh foods, for days after today and only with
  "Use up ingredients" on.
- Both stay away when empty and while searching.

**Add to shopping list** starts with the next seven days, or with the selected day of the month, 62 days at
most. The servings can be changed per recipe: the number is the total for those days, and what meals of those days
already put on the list is not added again. Afterwards it says what was left out and why: texts, recipes that are not
available, and meals that are on the list already.

### Rules

`/meal-plan/rules`, `/meal-plan/rules/new`, `/meal-plan/rules/:id`

- A rule shows how many recipes match, without looking at repeats. One whose category or label was deleted is marked.
- Whose labels count can be chosen in a household only, once a label is chosen. "Only mine" means the person who made the rule, whoever edits
  it. When they leave, anybody's labels count.
- Deleting a rule keeps the meals it filled. 30 rules at most.

### Plan settings

`/meal-plan/settings`

- They belong to the plan, so a household shares them.
- Removing a slot asks and removes its meals; the last slot stays. When the slots were changed on another device
  meanwhile, a removal is refused.
- The time zone is the account's. In a household it is the manager's: the others only see it.
- The calendar feed is each person's own. Turning it off and renewing the link ask first, as calendars that use it stop
  updating.

## Shopping list

`/shopping-list`

- The household's list, else the own one. It is live; ticks and servings show at once and are taken back when saving
  fails. Changes of the same item are sent one after the other, so the last tap counts on a slow connection too.
- "By recipe" or "Merged" is kept on the device, and offered only while there are recipes on the list.
- Merged: one line per food, in the app's language, by aisle, with the amounts side by side where the units do not add
  up.
- Items typed in ("2 l milk") can be changed and removed; the lines of recipes can only be ticked.
- Ticked items move to "In the cart", which is closed at every visit. "Clear" also takes recipes off the list that have
  nothing left open.
- Clearing and removing can be undone from the message.

## Settings

### Settings

`/settings`

- Visitors see language and theme and the way to log in; "Create account" only while registration is open.

### Profile settings

`/settings/profile`

- The username is checked while typing. Changing it breaks links to the profile. The photo is saved at once, the rest
  with Save.

### Account and security

`/settings/account`

- **Email:** needs the password, or a sign-in within the last 10 minutes for accounts without one. With mail set up, a
  confirmed address gets a link first, and that one sends the link to the new address; an address that is not confirmed
  only needs the link to the new one. Without mail an address that is not confirmed changes at once, and a confirmed one
  cannot change, which the row says.
- While the address is not confirmed and mail is set up, the link can be sent again, 3 times an hour.
- **Password:** shows for accounts that have one. Others can set one, unless password login is off.
- **Delete account:** asks for the username and for the password, or a sign-in within the last 10 minutes. The last
  admin cannot do it.

**Two-factor** (`/settings/account/two-factor`): needs a password. The backup codes show once, after setting up or
making new ones.

**Linked sign-ins** (`/settings/account/linked`): the row shows only when the server has providers. The only way to sign
in cannot be unlinked. Unlinking asks for the password.

**Devices** (`/settings/account/devices`): "Log out everywhere else" also revokes all API keys and disconnects connected
AIs. The calendar feed and webhooks go on working.

### Notification settings

`/settings/notifications`

- "Emails" switches all of them at once. Without mail on the server, they are off and cannot be switched.
- Mails go only to an address its owner confirmed (it may be a stranger's otherwise, and part of a mail's text is
  chosen by whoever causes it). Until then the email switches cannot be switched and a notice leads to the account
  settings, where the link can be sent again.
- New reports show to admins only, "Paused webhooks" only to people who have a webhook.

### Nutrition settings

`/settings/nutrition`

- "Show nutrition" hides the card for this person only. While it is off the daily needs are hidden, but kept.
- The daily needs are optional, private and for adults only (18 to 110). The day follows from the details, or is a
  number of one's own; only the chosen way is saved.

### Household

`/settings/household`

- Only the manager sees the ways to rename, invite and remove. They have to hand over before leaving, unless nobody else
  is left.
- People are found by the start of their username or a part of their name, from 2 characters on, never by email address.
  Inviting by email needs mail on the server.
- A new invite link shows once.

### Cooking history

`/settings/cooking-history`

- One month at a time, for oneself or, in a household, for everybody in it. Recipes the person cannot open are left out.

### Shared links

`/settings/shared-links`

- The links the person made. They can be copied while they work.

### Export and import

`/settings/data`, `/settings/data/import`

- The export has everything the person owns ([what exactly](data-export.md)), not the household's plan and list.
- Importing a file shows first what is in it, and saves nothing until "Import". Recipes are always taken, collections
  and history unless switched off, the meal plan and shopping list only when switched on: they replace the own ones.
- A file over the server's limit is refused before it is sent. When something in front of the server (a reverse proxy)
  refuses the upload, the page says that, and not that the file is over the server's limit.
- Recipes with a title that is there already are skipped, or imported as copies.
- Everything arrives private. The page has to stay open meanwhile, and at the end lists what was left out and why.
- When it stops halfway, what was saved stays, and the same file can be tried again.

### Connections

In "Data & connections" of the settings. What the admin turned off on the server is greyed out, and its page only says so.

A sheet that shows a secret (a key, a signing secret) is closed with "Done" only, not by a tap beside it.

**API keys** (`/settings/api-keys`): a key shows once, after it was made. Areas are Off, Read or Edit, or all at once with
"Read only" and "Everything"; neither turns on the admin area, which is offered to admins only and needs an end date.
Revoking asks first.

**Webhooks** (`/settings/webhooks`): the signing secret shows once, after adding a webhook or making a new one. A new
secret and deleting ask first. One that failed too often switches itself off and says so.

**Connect an AI** (`/settings/mcp`):

- The address shown is the configured one of the server, not the one of the browser, since other addresses do not work.
- The connected AIs come first, once there are some. A tap on one opens a sheet to change what it may do and until when,
  without connecting again, or to disconnect it. One that is not used for 180 days is
  disconnected.
- A key for a client without sign-in shows once, inside its configuration, and is then listed under API keys.

## Admin

### Overview

`/admin`

- Counts only, nothing from private recipes.

### Users

`/admin/users`, `/admin/users/:id`

- The own account cannot be suspended, deleted, logged out or changed in its role here.
- "Mark email as confirmed" is there while it is not. An account whose address is not confirmed cannot sign in through a
  provider by its address.
- The reset link is mailed to the person, and the admin does not see it. Without mail the admin gets it to pass on. The
  row is missing when password login is off.
- "Turn off 2FA" is for people who lost their codes. It is logged.
- Suspending ends all sessions at once. The person reads the reason at the login. Open invites of an admin end with a
  suspension, and when they become a user.
- "Log out everywhere" also revokes the API keys, disconnects connected AIs and turns off the calendar feed.
- Deleting asks to type the email address.

### Invites

`/admin/invites`

- An invite can be for one email address or for anyone. With mail and an address it is also sent; if that fails, the
  page says so. The link shows once.
- A note says when invites are not needed (registration open) or do not work (closed). While registration is closed none
  can be made.
- An invite used while registration is open still counts as used, and its creator hears about it.

### Instance settings

`/admin/settings`

- The default language is that of visitors and of accounts that chose none. Changing it renames the default categories
  and labels nobody renamed.
- The mail server is only shown, without its password, as it comes from the configuration. The test mail goes to the
  admin.

### Categories and labels

`/admin/categories`, `/admin/labels`

- Deleting asks, and says for a category how many recipes use it. The recipes stay.
- Labels have no order: they are listed by name everywhere.
- A category's share of the day (1 to 100%) decides the servings the nutrition card suggests. It is empty for categories
  that are not a meal.

### Foods

`/admin/foods`, `/admin/foods/new`, `/admin/foods/:id`

- Names show in the admin's language, else in English, else in any. The search covers all languages.
- A food needs a name in at least one language. Emptying the fields of a language takes it away. A name another food has
  is refused.
- A built-in food that was changed can be reset. A deleted one can be restored; an own food is gone for good. Recipes
  with a deleted food go back to automatic matching.
- "Fill in from USDA" replaces nutrition and source, and can be undone.

**Not matched yet** (`/admin/foods/unmatched`): names of ingredients that match no food, never with recipe titles. A
name from private recipes only shows once three people use it. A name too long for a spelling can only become a new food
or be ignored.

### Reports

`/admin/reports`, `/admin/reports/:id`

- Reports about the same thing are one entry, and an action closes all of them.
- What the owner made private meanwhile shows as not available: it can be handled, dismissed, or its owner suspended.
- A note is for the admins only.

### Communities

`/admin/communities`, `/admin/communities/:id`

- The row in the admin area is missing while `communities.enabled` is off.
- Creating and joining check first whether this server can be reached at its address. It only warns when it cannot: some
  networks do not let a server call itself from outside.
- Joining takes an invite link and shows the servers of the community before anything happens.
- Only the admin server can invite, remove a server or make another one the admin. An invite link is shown once.
- A server that does not answer shows since when. After a week its recipes leave Discover.
- When the admin server leaves, the one that joined first becomes the admin. It has to answer for that.
- When this server joins a community, everybody on it gets a notification.

### Backups

`/admin/backups`

- A backup has the database only, not the pictures. Each says which version of Risu its data is from. Manual ones and
  those from before a restore stay until somebody deletes them. Of more than ten, the older ones show on request.
- The ⋯ of a backup downloads, restores or deletes it. Restoring says what happens and wants a word typed. The page then
  waits until the server is back and goes to the login, as everyone is signed out. It waits as well when the answer got
  lost, and says so when the server still runs with the current data after half a minute.
- Automatic backups are saved with each change; changes made meanwhile are sent after it. The schedule (every few
  hours, daily, weekly, monthly) goes by the time zone of the server, which is named when its clocks differ from the
  browser's; its sheet says in words when the backups run and when the next one is. Next to the number to keep stands
  how far back that goes.

### Logs

`/admin/logs`

- The last 24 hours at first. Auto-refresh loads every 10 seconds. The download has what the filters show.

## Sign-in

### Setup

`/setup`

- Only while there is no account. With password login off, it offers the sign-in through a provider instead of the form.
  The default language chosen here also changes the page.

### Login

`/login`, `/login/2fa`

- The password form is hidden when password login is off. "Forgot password" needs mail; without it the page says to ask
  an admin. "Just browsing?" shows only while public content is on.
- A suspended person reads the reason and the end, but only after the right password, so that nobody else learns them.
  When a running session turns out to be suspended, the page says to ask an admin.
- Too many wrong passwords pause the login of that address; the message says for how long.
- When an AI app sends somebody here, the page names the app and offers to go back to it. After the login the consent
  page follows.

### Register

`/register`

- Open to everyone or with an invite link (`?invite=`), as the registration setting says. Closed registration refuses
  invites, too.
- An invite names who sent it. If it is for one email address, that cannot be changed.
- The username is suggested from the name and checked while typing. Sign-ins through a provider get one from the
  provider's name, with a number when it is taken.

### Forgot and reset password

`/forgot-password`, `/reset-password/:token`

- The answer is the same whether or not the address has an account.
- A reset link opens for somebody who is signed in, too. The new password ends all sessions of that account.

### Connecting an AI

`/connect?request=`, `/connect/error?reason=`

- The app chose its own name, so the page also names where the browser goes back to. "Not you?" signs out and comes back
  here.
- "Read only" and "Everything" set all areas at once, except the admin area. That is offered to admins only, is off at
  first and needs an end date. At least one area has to be on.
- After "Allow" the browser goes back to the app by itself. The error page never sends it there.
- What each area allows and what is chosen at first is in [mcp.md](mcp.md#what-the-person-sees).

## Shared pages and special states

### Shared recipe

`/s/:token`, `/s/:token/cook`

- For everyone who has the link, also without an account and with public content off. Servings, steps, cooking mode,
  print and nutrition work; labels, rating, cooked entries and similar recipes are left out.
- Signed-in people get a way back into the app, visitors a tile that leads to the login and back here.
- A link that was revoked, has expired or never existed gets the same page.

### Join a household

`/household/join?token=`, or the sheet behind an invite in the notifications and the household settings

- It says before confirming that the plan and the list are shared, and that the own ones are hidden until the person
  leaves.
- Somebody who is in a household already has to leave it first. An invite for an email address needs that address
  confirmed; the page says so to its owner only.

### Invite for a server

`/community/:token`

- Behind the invite link of a community, for everyone. Joining happens on the other server, so the page explains where to paste
  the link there.

### Report

Sheet from others' public recipes, collections and profiles

- The owner does not learn who reported. A second report is refused while the first is open.

### API documentation

`/api/docs`

- Made from the OpenAPI document. It can be turned off in the configuration.
