# Changelog

All notable changes are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and versions follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added
- Discover can be filtered by total time and difficulty, and sorted by the quickest first.

### Changed
- The meal plan is one list of days from today on: more load as you scroll down, and a line marks where a week starts. The month is a calendar now, and the way to look back at past days. The setting "Show past days" is gone, and `showPastDays` from the API.
- The meal plan switches between the list and the month with a button beside its settings, and opens the way you left it, on every device.
- The search in Discover finds recipes by their category too, also by one that only another server has.
- An AI that plans a private recipe in a household asks to share it, instead of planning only its name.
- Meal plan rules, foods, the server settings, the profile and the daily needs ask before unsaved changes are lost.
- A new API key or webhook secret stays on screen until "Done", so a tap beside it does not lose it.
- When the app takes long to load, it says that it is still loading instead of that it could not start.

### Fixed
- The source of a recipe opens its website again instead of "not found".
- Times such as "1-1/2 hours", "1h30", "2:30 minutes" and "1,000 seconds" become timers of the right length.
- Scaled spoon amounts are closer: half as much again of ¼ tsp is ⅜ tsp, not ¼ tsp.
- Tiny amounts no longer show as 0.
- Tapping an item on the shopping list twice quickly on a slow connection ends as tapped last.
- Steps, timers and "cooked today" of one account no longer show to the next one on the same device after a session expired.
- On an iPhone held sideways, nothing is under the notch any more, and tapping a field does not zoom in.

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
- About 1000 built-in foods in English and German that ingredients link to on their own.
- An estimate of the nutrition per serving, compared with your own daily needs if you set them.

### Household
- A shared shopping list, sorted by aisle and updated live on every device.
- A shared meal plan that rules can fill, with a calendar feed.

### Communities (experimental)
- Servers can form a community and see each other's public recipes in Discover, with copies that name where they came from.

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
