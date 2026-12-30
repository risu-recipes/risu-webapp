# Changelog

All notable changes are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and versions follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added
- Foods say which allergens and animal products they contain. Admins can change this on a food's page, and see which foods
  are not checked yet.
- Everyone can set their diet and allergies under Settings › Diet & allergies. Meal plan rules leave out what somebody in
  the household can't eat, planned meals that don't suit everyone are marked, and recipes show what in them does not suit
  you. The members of a household see each other's diet and allergies.
- Admins can bring the recipes of TheMealDB, or of any website that offers them in Risu's format, into Discover (Settings ›
  Admin › Recipe sources, see docs/recipe-sources.md). Nothing is read until a source is added.
- Recipes from Discover can be planned without saving them, also those of other servers and recipe sources, and a meal plan
  rule can pick from them ("Recipes from Discover"). The plan keeps a copy, so the meal stays when the server or source is
  gone. After cooking such a recipe you can save it or just mark it as cooked.
- A recipe that gives no servings can be planned and shopped for more than once at a time.
- A meal plan rule can ask for a diet, leave out more contents, or ignore everyone's dietary needs.
- Import with AI: a recipe from photos, a PDF, a text, an idea or a page without recipe data. An admin turns it on with a
  key for OpenAI, Anthropic or Google Gemini, or with an own server such as Ollama, and sets who can use it and how
  often. Without a key, people can use their own AI chat as before.
- AI chat: ask for a new recipe, find one of yours, or change a recipe with "Edit with AI". You see every change before
  you save it.
- Fill the meal plan with AI: say what you feel like, and it suggests meals from your recipes and Discover that follow your
  rules and suit everyone in the household. Swap single meals, then add them all with one tap; undo brings the old plan back.
- The AI chat also knows your shopping list, your meal plan and what you cooked: "Add milk", "What's for dinner tomorrow?",
  "Move Friday's pasta to Saturday" or "What haven't we cooked in a while?". Every change is shown first and needs a tap.
- The + asks how to add a recipe: manually, from a link or with AI. So does "Add recipe" on the empty recipe list.
- The squirrel in the logo at the top left looks up when you hover over it.

### Changed
- Cooking mode's last screen no longer repeats the last step.
- `email.from` has to be a valid address, such as `Recipes <recipes@example.com>`. Some malformed ones, for example an
  address in quotes, were repaired before; sending a mail with them now fails.

## [1.1.0] - 2026-12-29

### Added
- Demo mode for a public demo: the whole app can be used, but nothing is saved (`demo.enabled`).
- One command installs and updates Risu with Docker (`packaging/docker.sh`, see the README).

## [1.0.0] - 2026-12-27

The first stable release of Risu, and the first one published from this public repository. What Risu can do is
listed in the README and under 0.5.0 in CHANGELOG.md; below are the changes since that beta.

### Added
- Discover can be filtered by total time and difficulty, and sorted by the quickest first.

### Changed
- The meal plan is one list of days starting today, with a month calendar for looking back. The "Show past days" setting and `showPastDays` in the API are gone.
- A button next to the meal plan settings switches between list and month, and the last view is kept on every device.
- Search in Discover also finds recipes by category, including categories that only exist on another server.
- When an AI adds a private recipe to a household meal plan, it asks to share the recipe instead of adding only its name.
- Meal plan rules, foods, server settings, the profile and daily needs ask before discarding unsaved changes.
- A new API key or webhook secret stays on screen until you press "Done".
- A slow start says the app is still loading instead of saying it could not start.

### Fixed
- A recipe's source link opens the website again instead of showing "not found".
- Times such as "1-1/2 hours", "1h30", "2:30 minutes" and "1,000 seconds" become timers of the right length.
- Scaled spoon amounts are more accurate (1.5 times ¼ tsp is ⅜ tsp), and tiny amounts no longer show as 0.
- Tapping a shopping list item twice quickly on a slow connection keeps the result of the last tap.
- After a session expires, the next account on the same device no longer sees the previous one's steps, timers and "cooked today".
- On an iPhone held sideways, nothing sits under the notch, and tapping a field no longer zooms in.

## [0.5.0] - 2026-12-26

The first release of Risu, a self-hosted recipe app for a household and its friends. It is a **beta**: everything below
works, but it has not been used for long yet, so keep backups.

### Recipes
- Recipes with pictures, steps, labels, categories and ratings, visible to you, your household or everyone.
- An editor for typing ingredients line after line, with unsaved drafts kept.
- Search and Discover, "What can I cook?" with the foods you have, and "More like this" on every recipe.
- Collections, share links that work without an account, and changing several recipes at once.
- Adding a recipe from the link of a website, and import from Nextcloud Cookbook, Mealie, Tandoor, Paprika and JSON.
- Cooking mode with step timers, a history of what you cooked, unit conversion and printing.

### Foods and nutrition
- About 1000 built-in foods in English and German that ingredients link to automatically.
- An estimate of the nutrition per serving, compared with your own daily needs if you set them.

### Household
- A shared shopping list, sorted by aisle and updated live on every device.
- A shared meal plan that can be filled by rules, with a calendar feed.

### Communities (experimental)
- Servers can form a community and see each other's public recipes in Discover, and copies show where they came from.

### Accounts and administration
- Sign-in with email and password or OIDC, two-factor codes, invites, and `reset-admin` for lockouts.
- Admin pages for users, invites, categories, foods, reports, settings and logs.
- Scheduled backups with restore in the app, and an export of everything a user owns.
- Notifications in the app and by email.

### For automations
- A REST API with personal keys, webhooks, and a built-in MCP server for AI assistants.

### Installing
- One Docker image for amd64 and arm64.
- Without Docker: a script for Proxmox VE that creates a container with Risu (`update` in it updates Debian and Risu),
  and one for Debian and Ubuntu (`risu update`).
- An installable web app (PWA) in English and German. It needs Chrome or Edge 111, Firefox 128, Safari 16.4 or newer.
