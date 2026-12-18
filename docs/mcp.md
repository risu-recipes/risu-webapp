# MCP server

The API has a built-in [Model Context Protocol](https://modelcontextprotocol.io) server, so AI assistants can do nearly everything you
can do in the app: recipes, collections, the shopping list, the meal plan, your household, profile and notifications, and
for admins the admin area too.

- **URL:** `<public_url>/api/v1/mcp` (for example `https://recipes.example.com/api/v1/mcp`)
- **Transport:** streamable HTTP, stateless (every request stands alone, there are no sessions). Only `POST` is accepted.
- **Auth:** an API key as `Authorization: Bearer risu_...`. Create one in the settings with the scopes the assistant needs.
  A session cookie does not work here, and OAuth is not supported yet. "Create a key for this client" on Settings > MCP
  makes a key named "MCP client" and the date, with every scope except the admin and share link ones, that expires after
  365 days. Admins who want the admin tools create a key with the admin scopes on the API keys page; those keys must expire.
- **Switch it off:** `mcp.enabled: false` (`RISU_MCP_ENABLED=false`); the endpoint then answers 404.
- **Rate limit:** the per-key limit of the REST API applies (`429` with `Retry-After`).
- **Body size:** up to 1 MB, like the REST API; a bigger request gets `413` with a JSON-RPC error (code `-32000`).

## Client setup

Claude Code:

```sh
claude mcp add --transport http risu https://recipes.example.com/api/v1/mcp --header "Authorization: Bearer risu_..."
```

Clients with a JSON config that take remote servers with headers (Claude Code `.mcp.json`, Cursor, and similar):

```json
{
  "mcpServers": {
    "risu": {
      "type": "http",
      "url": "https://recipes.example.com/api/v1/mcp",
      "headers": { "Authorization": "Bearer risu_..." }
    }
  }
}
```

Claude Desktop cannot send a custom header to a remote server. Use the `mcp-remote` bridge in `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "risu": {
      "command": "npx",
      "args": ["mcp-remote", "https://recipes.example.com/api/v1/mcp", "--header", "Authorization:${RISU_AUTH}"],
      "env": { "RISU_AUTH": "Bearer risu_..." }
    }
  }
}
```

## Tools

Each tool checks the scope of the key and answers with a tool error that names the missing scope when it is not there.
Results come as structured content, plus a short text line and the same data as JSON for clients that only show text.
Errors (not found, not allowed, invalid input) are tool errors with a readable message; nothing internal is passed on.
Tools that delete or overwrite carry the `destructiveHint` annotation, so a client can ask before it runs them.

### Recipes (`recipes:read`, `recipes:write`)

| Tool | What it does |
|---|---|
| `list_recipes` | Your recipes (or `household`, `public`, `all`), filter by search text `q` (title, description, ingredients, same as the app), `language`, `category`, `label`; sort and page |
| `get_recipe` | One recipe with ingredients and steps |
| `create_recipe`, `update_recipe`, `delete_recipe`, `copy_recipe` | Create, change, delete or copy a recipe. `update_recipe` takes only the fields to change (`changes`) and keeps the rest; a list that is sent (ingredients, steps, sources, categories) replaces the old list as a whole. Send the recipe's `updatedAt` as `baseUpdatedAt` so a newer version is not overwritten |
| `list_categories`, `list_labels` | The ids for the filters and for `categoryIds` |
| `set_recipe_labels` | Your labels on a recipe |
| `mark_cooked`, `list_cooked`, `delete_cooked_entry` | The cooking log |
| `list_saved_recipes`, `save_recipe`, `unsave_recipe`, `request_public_recipe` | Saved recipes of other people |
| `rate_recipe`, `remove_rating` | Ratings |
| `discover`, `get_user_profile` | Public recipes and public profiles |
| `report_content` | Reports a recipe, collection or profile to the admins |

### Collections (`recipes:read`, `recipes:write`)

| Tool | What it does |
|---|---|
| `list_collections`, `list_public_collections`, `get_collection`, `list_recipe_collections` | Your collections, public ones, one collection, the collections a recipe is in |
| `create_collection`, `update_collection`, `delete_collection` | Manage your collections |
| `add_recipe_to_collection`, `remove_recipe_from_collection`, `reorder_collection` | The recipes in a collection |
| `save_collection`, `unsave_collection` | Saved collections of other people |

### Shopping list (`shopping_list:read`, `shopping_list:write`)

The list is the household's while you are in one.

| Tool | What it does |
|---|---|
| `get_shopping_list` | The list |
| `add_shopping_items`, `update_shopping_item`, `delete_shopping_item`, `set_shopping_items_checked` | Items you name yourself |
| `add_recipe_to_shopping_list`, `update_shopping_list_recipe`, `remove_recipe_from_shopping_list` | A recipe's ingredients, optionally scaled |
| `add_meal_plan_to_shopping_list` | The planned recipes of a range of dates |
| `clear_checked_items`, `clear_shopping_list`, `restore_shopping_list` | Clear the list, and undo that |

### Meal plan (`meal_plan:read`, `meal_plan:write`)

The plan is the household's while you are in one.

| Tool | What it does |
|---|---|
| `get_meal_plan` | Slots and entries for a range of dates |
| `add_meal_plan_entry`, `move_meal_plan_entry`, `delete_meal_plan_entry`, `reroll_meal_plan_entry` | Entries: a recipe or a free text in a slot |
| `fill_meal_plan` | Fills the free slots of a range from the plan's rules |
| `set_meal_plan_slots`, `update_meal_plan_settings` | Slots and settings |
| `list_meal_plan_rules`, `create_meal_plan_rule`, `update_meal_plan_rule`, `delete_meal_plan_rule` | The rules the fill uses |
| `preview_meal_plan_rule` | Counts the recipes a rule would match (a read) |

### Household (`household:read`, `household:write`)

| Tool | What it does |
|---|---|
| `get_household`, `list_household_invites`, `list_received_household_invites` | The household and its invites |
| `search_household_invitees` | Up to 8 people by the start of their username or part of their name, and whether each can be invited (manager only) |
| `create_household`, `update_household`, `leave_household` | Your household |
| `remove_household_member`, `transfer_household_manager` | For the manager |
| `invite_to_household`, `revoke_household_invite` | Invites to a named person (`userId`, `username` or `email`); invite links are made in the app |
| `accept_household_invite`, `decline_household_invite` | Invites you received |

### Profile and notifications (`profile:*`, `notifications:*`)

| Tool | Scope | What it does |
|---|---|---|
| `get_my_account` | `profile:read` | Your account, profile and preferences |
| `update_profile`, `update_preferences` | `profile:write` | Change them |
| `list_notifications`, `get_unread_notification_count`, `get_notification_preferences` | `notifications:read` | Your notifications |
| `mark_notification_read`, `mark_all_notifications_read`, `delete_notification`, `update_notification_preferences` | `notifications:write` | Change them |

### Admin (`admin:read`, `admin:write`)

Only admins see these tools, and only admins can create a key with the admin scopes (which must have an expiry). Changing a
user's role and creating sign-up invites are not here, and REST refuses them to keys too: a leaked key could otherwise
register an account, make it an admin and take over the instance in the browser.

| Tool | What it does |
|---|---|
| `get_admin_overview` | The numbers of the admin dashboard |
| `get_instance_settings`, `update_instance_settings` | Instance settings (registration, mail and so on) |
| `list_invites`, `revoke_invite` | Invites to the instance (new ones are made in the app) |
| `list_users`, `suspend_user`, `unsuspend_user`, `revoke_user_sessions` | Users |
| `list_admin_categories`, `create_category`, `update_category`, `delete_category` | Categories |
| `create_label`, `update_label`, `delete_label` | Labels (listed by text; they have no order of their own) |
| `list_reports`, `get_report`, `resolve_report`, `dismiss_report`, `make_reported_content_private`, `suspend_reported_owner` | Reports |
| `list_backups`, `create_backup` | Backups |
| `list_logs` | Recent log entries, filtered by level, area, time and text (the download stays in the web app) |

## Resources

- `recipe://format`: the JSON Schema of the recipe that `create_recipe` takes; `update_recipe` takes any subset of its fields.

## What the tools can reach

The tools call the same services as the REST API, as the user behind the key: they see only what that user may see
(own recipes, the household's and public ones), and the admin tools are there only for admins.

Some things stay in the web app, because a key should never hand out a secret that grants access, or do something that
cannot be undone:

- share links (a REST key reaches them only with the `share_links` scopes), the calendar feed, password reset links,
  household invite links and sign-up invites
- changing a user's role
- API keys, webhooks, the data export and deleting your account
- deleting users, and downloading, restoring or deleting backups
