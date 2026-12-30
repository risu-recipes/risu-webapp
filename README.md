<div align="center">

<img src="apps/web/public/logo512.png" alt="Risu, a white squirrel" width="112" />

# Risu

### Every recipe your household cooks, on a server you own.

Collect recipes, plan the week and shop from one list, together with the people you cook with.

[Website](https://risu-recipes.org) · [**Live demo**](https://demo.risu-recipes.org) · [Install](https://risu-recipes.org/en/install/) · [Docs](https://risu-recipes.org/en/docs/) · [What's new](https://risu-recipes.org/en/changelog/)

[![Latest release](https://img.shields.io/github/v/release/risu-recipes/risu-webapp?label=release&color=f0a53a)](https://github.com/risu-recipes/risu-webapp/releases)
[![License: AGPL-3.0](https://img.shields.io/badge/license-AGPL--3.0-6b7280)](LICENSE)
[![CI](https://github.com/risu-recipes/risu-webapp/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/risu-recipes/risu-webapp/actions/workflows/ci.yml)

<img src="docs/images/hero.webp" alt="Three phones with Risu: the recipe list, a recipe for Thai red curry and the meal plan of a week" width="900" />

</div>

## Why Risu?

Hi, I'm Jan, and cooking is one of my favourite things to do. When I went looking for a self-hosted recipe app, I couldn't
find one that felt modern and had everything I use each week: a proper meal plan, a shopping list for the whole household,
and a cook mode that works with flour on your hands. So in 2022 I started building my own.

It began as an app for my own kitchen. Now it's open source, for everyone who wants their recipes on their own server.

*Risu* (栗鼠) is Japanese for squirrel. Squirrels gather what they need and keep it somewhere safe, and that felt right for
a recipe collection.

## A week with Risu

It starts with your recipes. Paste a link, move over from **Mealie, Tandoor, Paprika or Nextcloud Cookbook**, or let your
AI assistant type up the card in your grandmother's handwriting. Then the week begins:

<table>
<tr>
<td width="25%" valign="top"><img src="docs/images/plan.webp" alt="The meal plan" /></td>
<td width="25%" valign="top"><img src="docs/images/shopping.webp" alt="The shopping list" /></td>
<td width="25%" valign="top"><img src="docs/images/cook.webp" alt="A step in cook mode" /></td>
<td width="25%" valign="top"><img src="docs/images/discover.webp" alt="Public recipes in Discover" /></td>
</tr>
<tr>
<td valign="top"><b>Plan</b><br />Fill breakfast, lunch and dinner, or set rules like "pasta on Fridays" and let the plan fill itself.</td>
<td valign="top"><b>Shop</b><br />One list for the household. The same ingredient from three recipes is one line, and ticks show up on every phone.</td>
<td valign="top"><b>Cook</b><br />One step at a time, with only the ingredients it needs and a timer that is already set.</td>
<td valign="top"><b>Discover</b><br />See what others on your server cook. Save it, rate it, or make your own version.</td>
</tr>
</table>

## Get started

Want to look first? The [live demo](https://demo.risu-recipes.org) is the real app with sample recipes; nothing you do in
it is saved.

For your own Risu you need a computer or server with Docker. This sets it up and tells you where to open it:

```sh
curl -fsSL https://raw.githubusercontent.com/risu-recipes/risu-webapp/main/packaging/docker.sh | sh
```

Open the address it shows right away: the first account becomes the admin. Run the same command again to update.

You would rather write the `compose.yaml` yourself, use your own domain, or install on **Proxmox** or **Debian** without
Docker? The [self-hosting guide](docs/self-hosting.md) covers all of it, with reverse proxies, backups and updates.

## What's inside

<table>
<tr>
<td width="50%" valign="top">

#### 🍲 Recipes

- Ingredients, steps, a cover picture and one picture per step
- Import from recipe websites, other apps or a file
- Metric and imperial units, and servings that scale
- About 1000 built-in foods with an estimate of the nutrition per serving
- "What can I cook?" finds recipes for what you have at home
- Collections, categories and labels

</td>
<td width="50%" valign="top">

#### 🏡 Together

- Households share a meal plan, a shopping list and what they cooked
- Each recipe is private, shared with the household, or public
- Share links for private recipes
- Communities: servers of friends see each other's public recipes (experimental)
- Recipes of TheMealDB in Discover, if the admin adds it
- English and German

</td>
</tr>
<tr>
<td width="50%" valign="top">

#### 🤖 AI and integrations

- Turn a photo, a PDF, a text or just an idea into a recipe, with your key for OpenAI, Anthropic or Google Gemini or a local model
- Chat with the AI to invent a recipe, find one of yours or change one, and check every change before you save it
- Ask it what is for dinner, or have it add milk to the shopping list and move a meal; every change needs your tap
- Let the AI fill your meal plan from your own recipes and Discover, by your rules and wishes
- Built-in MCP server: Claude and other assistants add recipes, change them and fill the shopping list
- REST API with personal keys, and webhooks
- Calendar feed of the meal plan
- Everything works without AI too

</td>
<td width="50%" valign="top">

#### 🔐 Your server, your rules

- Single sign-on (OIDC), two-factor codes and invites
- Automatic backups, also before every update
- Export of everything you own, whenever you want
- No tracking and no telemetry
- Admins see how many private recipes there are, not what is in them

</td>
</tr>
</table>

Risu installs like an app on phones and computers. It needs Chrome or Edge 111, Firefox 128 or Safari 16.4 (iOS 16.4), or
newer. The browser contacts one other site, TheMealDB, for pictures of known ingredients
([what is sent to it](docs/configuration.md#requests-to-other-sites)). Backups, which admins can download, hold all data
(see [SECURITY.md](SECURITY.md)).

## Documentation

| | |
|---|---|
| [Self-hosting](docs/self-hosting.md) | Install, reverse proxy, backups, updates, locked out |
| [Configuration](docs/configuration.md) | Every setting |
| [How it works](docs/how-it-works.md) | Who sees what, households, meal plan |
| [API](docs/api.md), [webhooks](docs/webhooks.md), [MCP server](docs/mcp.md) | Connect other programs and AI assistants |
| [Communities](docs/communities.md) | Connect your server with others |
| [Recipe sources](docs/recipe-sources.md) | Bring recipes from TheMealDB or a website into Discover |
| [Data export and backups](docs/data-export.md) | What is in an export and a backup |

Guides for everyday use are on the [website](https://risu-recipes.org/en/docs/).

## Help and ideas

Found a bug or have an idea? [Open an issue](https://github.com/risu-recipes/risu-webapp/issues). If you like Risu, a star
helps others find it.

## Development

You need Node 24, pnpm 9 and Bun 1.5. The repository is a pnpm workspace managed with Turbo:

- `apps/web`: the Vite + React app
- `apps/api`: the Bun + Hono API; in the Docker image it also serves the built web app
- `packages/shared`: code shared between apps (`@risu/shared`), consumed as TypeScript source
- `packages/eslint-config`: the ESLint rules every package uses

```sh
pnpm install
cp apps/api/.env.example apps/api/.env      # set RISU_SERVER_PUBLIC_URL=http://localhost:5173
cp apps/web/.env.example apps/web/.env
pnpm dev                                     # API and web app (Vite forwards /api to the API)
```

| Command | What it does |
|---|---|
| `pnpm build` | Build all packages (web output: `apps/web/dist`) |
| `pnpm test` | Unit and API tests |
| `pnpm lint` | Lint (`pnpm lint:fix` to fix) |
| `pnpm typecheck` | Type-check all packages |
| `pnpm e2e` | Playwright end-to-end tests against the built app (see `apps/web/e2e/README.md`) |

See [CONTRIBUTING.md](CONTRIBUTING.md) and [docs/releasing.md](docs/releasing.md).

## License

[GNU AGPL-3.0](LICENSE). If you run a modified version for others over a network, you must offer them its source.
Security issues: see [SECURITY.md](SECURITY.md).
