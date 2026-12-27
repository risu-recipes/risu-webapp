# Changelog

All notable changes are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and versions follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added
- Discover can be filtered by total time and difficulty, and sorted by the quickest first.

### Changed
- The meal plan is now one list of days starting today. More days load as you scroll down, and a line marks where each week starts. The month view is now a calendar, and it is where you look back at past days. The "Show past days" setting has been removed, as has `showPastDays` in the API.
- A button next to the meal plan settings switches between the list and the month. The meal plan opens in the view you last used, on every device.
- Search in Discover also finds recipes by category, including categories that only exist on another server.
- When an AI adds a private recipe to a household meal plan, it asks to share the recipe instead of adding only its name.
- Meal plan rules, foods, server settings, the profile and daily needs now ask before discarding unsaved changes.
- A new API key or webhook secret stays on screen until you press "Done", so an accidental tap outside no longer closes it.
- When the app is slow to load, it now says it is still loading instead of saying it could not start.

### Fixed
- A recipe's source link opens the website again instead of showing "not found".
- Times such as "1-1/2 hours", "1h30", "2:30 minutes" and "1,000 seconds" become timers of the right length.
- Scaled spoon amounts are more accurate: 1.5 times ¼ tsp is now ⅜ tsp, not ¼ tsp.
- Tiny amounts no longer show as 0.
- Tapping a shopping list item twice quickly on a slow connection now keeps the result of the last tap.
- After a session expires, one account's steps, timers and "cooked today" no longer show to the next account on the same device.
- On an iPhone held sideways, nothing sits under the notch any more, and tapping a field no longer zooms in.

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
