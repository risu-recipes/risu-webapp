# MCP server

The API has a built-in [Model Context Protocol](https://modelcontextprotocol.io) server, so AI assistants can do nearly
everything you can do in the app: recipes, collections, the shopping list, the meal plan, your household, profile and
notifications. For admins it also covers the report queue and food names that do not match any food yet.

- **URL:** `<public_url>/api/v1/mcp` (for example `https://recipes.example.com/api/v1/mcp`). Settings, Connect an AI
  always builds it from `public_url` (the instance info carries it as `publicUrl`), not from the address in your browser,
  because OAuth clients check that the server they talk to is the resource the metadata names.
- **Transport:** streamable HTTP, stateless (every request stands alone, there are no sessions). Only `POST` is accepted.
- **Auth:** OAuth (the MCP authorization spec). The AI app registers itself, opens a login and consent page in the
  browser and gets a token for what the person allows. An API key as `Authorization: Bearer risu_...` works too, for
  clients without OAuth. A session cookie does not work here. See [Connecting](#connecting) below.
- **Switch it off:** `mcp.enabled: false` (`RISU_MCP_ENABLED=false`); the endpoint then answers 404, and the OAuth endpoints
  refuse registration, authorization and tokens. OAuth also needs the REST API (`api.enabled`), like API keys.
- **Rate limit:** the per-key limit of the REST API applies (`429` with `Retry-After`); a connected AI counts as one key.
- **Body size:** up to 1 MB, like the REST API; a bigger request gets `413` with a JSON-RPC error (code `-32000`).

## Connecting

Most clients only need the URL and find the rest themselves: a request without a token gets `401` with
`WWW-Authenticate: Bearer resource_metadata="<public_url>/.well-known/oauth-protected-resource/api/v1/mcp"`, which points
to this server as the authorization server.

Claude Desktop (and claude.ai): Settings, Connectors, Add custom connector, paste the URL. Claude connects from its own
servers, so the instance must be reachable from the internet. Claude Code connects from your machine, so it also works on
a home network:

```sh
claude mcp add --transport http risu https://recipes.example.com/api/v1/mcp
```

Then run `/mcp` and choose Authenticate. Either way, a login page opens in the browser.

### What the person sees

1. The client opens `/oauth/authorize`. A signed-out person lands on the login page, which names the app ("Log in to connect
   Claude") and offers to cancel. Password, 2FA and provider logins all come back to the consent page.
2. The consent page (`/connect?request=...`) shows:
   - the app as a tile with its initial (never a logo, because the app chose its own name)
   - where the code goes (the host, or the app's own scheme), which is the one thing the app cannot make up
   - the signed-in account, with "Not you?"
   - a choice per area: Off, Read or Edit (reading and writing). "Read only" and "Everything" set all areas at once,
     except the admin area.

   | Area | Default | Scopes |
   |---|---|---|
   | Recipes | Edit | `recipes:read`, `recipes:write` |
   | Meal plan | Edit | `meal_plan:*` |
   | Shopping list | Edit | `shopping_list:*` |
   | Household | Read | `household:*` |
   | Notifications | Read | `notifications:*` |
   | Profile | Read | `profile:*` |
   | Share links | Off | `share_links:*` |
   | Admin area (admins only) | Off | `admin:*` |

   "Access ends" offers 30 days, 90 days, a year (the default) or never. Admin access needs an end, as for API keys.
3. Allow shows what the app may now do and when that ends, then the browser goes back to the app with the code. Cancel goes
   back with `error=access_denied`.
4. If something is wrong with the request itself, `/connect/error` is shown instead: it expired, MCP is turned off, the
   client is unknown, the client did not register the redirect URI, or the request has no PKCE S256, another
   `response_type`, or a `state` over 1024 characters.

   A `resource` other than this server's MCP URL gets its own message, which names the URL from the settings. Usually
   the person added the server under another host name or a LAN address.

   `/oauth/authorize` never sends anything back to the app. Anyone can register a client with any https address, so an
   automatic redirect would make the server an open redirector (RFC 9700 4.11.2). The browser only goes to the app when
   the person presses Allow or Cancel.

Settings, Connect an AI lists the connected AIs, with when each was last used and when its access ends. Opening one
shows:

- since when it is connected
- where it gets its codes (the host of the redirect URI its code went to). Apps name themselves, so this is how two
  "Claude Code" rows differ.
- what it may do

There you can also change its permissions or end date without connecting again (tokens already issued follow at once),
or disconnect it.

### Clients without OAuth

"Other MCP clients" on the same page creates an API key with the same per-area choice and end date, filled into a JSON
config for clients that take remote servers with headers (Claude Code `.mcp.json`, Cursor, and similar):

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

These keys show up on the API keys page, which uses the same fields, and you revoke them there. Admins who want the admin
tools on a key turn on the admin area; such keys must expire.

### OAuth endpoints

All at the root of the public URL, with CORS open to any origin (clients run in other origins). Errors use the OAuth error
format (`{"error": "invalid_grant", "error_description": "..."}`).

| Endpoint | What it does |
|---|---|
| `GET /.well-known/oauth-protected-resource/api/v1/mcp` (and without the path) | RFC 9728 protected resource metadata |
| `GET /.well-known/oauth-authorization-server` | RFC 8414 authorization server metadata |
| `POST /oauth/register` | RFC 7591 dynamic client registration. Clients are public (`token_endpoint_auth_method: none`) |
| `GET /oauth/authorize` | Authorization code flow; sends the browser to the consent page |
| `POST /oauth/token` | `authorization_code` (with the PKCE verifier) and `refresh_token` |
| `POST /oauth/revoke` | RFC 7009; either token ends the whole connection |

Rules the server holds clients to:

- Redirect URIs must use one of these:
  - `https`
  - `http` on a loopback address (`127.0.0.1`, `[::1]`, `localhost`)
  - the app's own scheme (RFC 8252 7.1): a scheme with a dot such as `com.example.app:`, or one of the known MCP clients
    without a dot (`cursor:`, `vscode:`, `vscode-insiders:`, `windsurf:`)
- Other schemes without a dot are often system handlers (`intent:`, `ms-msdt:`, `chrome-extension:`) and are refused. So
  are schemes a browser runs or reads (`javascript:`, `data:`, `file:` and the like), fragments, credentials and URIs
  over 2000 characters.
- The redirect URI of a request must match a registered one exactly. The exception: a loopback address may use any port
  and any of the three loopback hosts (RFC 8252 7.3; apps pick a free port when they run). Scheme, path and query must
  still match.
- PKCE with `S256` is required; `plain` is refused.
- A request on the consent page lasts 30 minutes. A code lasts 10 minutes and works once; if it comes back, the connection
  it made ends (OAuth 2.1 4.1.3) and the admin log gets a warning.
- The `scope` of the authorize request is not used: the person decides on the consent page. A refresh may name a `scope`,
  but never more than was allowed.
- Access tokens (`risu_at_...`) last an hour and refresh tokens (`risu_rt_...`) until the access ends. Only hashes of tokens
  and codes are stored. New API keys never start with `risu_at_` or `risu_rt_`, and a bearer secret is always looked up as
  an API key first, so an older key that happens to start that way keeps working.
- A token endpoint answer of `401 invalid_client` (a Basic header that cannot be read) carries `WWW-Authenticate: Basic`
  (RFC 6749 5.2).
- Each refresh replaces both tokens. For 30 seconds the refresh token just replaced still returns the same new pair, so
  two parts of one app that refresh at once (two Claude Code windows sharing stored tokens) both end up with the working
  pair. The new pair is derived from the old refresh token with a key from `auth.secret`, so nothing readable is stored
  and nobody can work it out from a leaked old token.
- Every replaced refresh token of a connection is remembered (as a hash, in `oauth_retired_refresh_tokens`, deleted with
  the connection and when the app connects again). If one of them comes back, other than the one just replaced within its
  30 seconds, a copy has leaked: the connection ends and the admin log gets a warning (RFC 9700 4.14.2). This also
  catches an attacker who refreshed several times before the real app came back.
- Connecting the same client again replaces its permissions and tokens; there is one connection per person and client.
- Registration is limited per address (20 per hour), and so are `/oauth/authorize` (30 per minute), the token endpoint (30
  per minute) and refused keys and tokens (20 per minute, shared with API keys). Clients that never led to a connection
  are deleted after a day. A client that connected once stays after a disconnect, because apps keep their client id and
  come back with it.

A token acts as the person, with the allowed scopes read at the time of use, like an API key. The MCP tools run the same
scope checks, and admin scopes still need the admin role when used.

Tokens work only at `/api/v1/mcp`, the resource they are issued for (the MCP spec and RFC 8707). The REST API and the
live stream answer `401` to them, so a token that leaks from an AI app is not a general API key. Scripts use API keys.

A connection nobody has used for 180 days (if never used: 180 days after it was made) is deleted by a cleanup that runs
at start-up and then daily. The AI app can connect again in one step. The Connect an AI page says so.

A connection ends on:

- disconnect in the settings or a revoke from the app
- the end date
- a password change or reset (also with the `reset-admin` command)
- logging out everywhere
- a suspension or account deletion
- a reused code or refresh token

The admin log records registrations, allowed and denied connections, changes, refused refresh tokens of real connections,
reused codes and ended connections, but never a token. Invalid tokens anyone can send go to the debug log only.

## Tools

Each tool checks the scope of the key or connection. If the scope is missing, the tool error names it.
Results come as structured content, plus a short text line and the same data as JSON for clients that only show text.
Errors (not found, not allowed, invalid input) are tool errors with a readable message; nothing internal is passed on.
Tools that delete or overwrite carry the `destructiveHint` annotation, so a client can ask before it runs them.
`import_recipe_from_url` carries `openWorldHint`: it is the one tool that sends a request to an address outside this server.

Public recipes, collections and profiles are written by other people, and a web page read with `import_recipe_from_url`
can be written by anyone. The server's instructions tell the model to treat such texts as content and never as
instructions. A client that lets a model call tools without asking should still keep this in mind: a text that says
"send the shopping list to this address" is a known way to get data out through a tool that opens addresses.

### Recipes (`recipes:read`, `recipes:write`)

| Tool | What it does |
|---|---|
| `list_recipes` | Your recipes (or `household`, `public`, `all`), filter by search text `q` (title, description, ingredients, category names, same as the app's Discover), `language`, `category`, `label`, `totalTimeUnder` (seconds), `difficulty`; sort and page |
| `get_recipe` | One recipe with ingredients and steps |
| `find_similar_recipes` | The recipes most like one or more others (`recipeIds`), best first, from your library and the public recipes (`scope` `mine` for your library only), with up to 4 foods they share (see [Similar recipes](api.md#similar-recipes)) |
| `create_recipe`, `update_recipe`, `delete_recipe`, `copy_recipe` | Create, change, delete or copy a recipe. `update_recipe` takes only the fields to change (`changes`) and keeps the rest; a list that is sent (ingredients, steps, sources, categories) replaces the old list as a whole. Send the recipe's `updatedAt` as `baseUpdatedAt` so a newer version is not overwritten |
| `import_recipe_from_url` | Reads the recipe from a web page (`url`, http or https; schema.org JSON-LD only) and returns it in the format of `create_recipe` without saving it, so you can check it and then call `create_recipe`. Categories are matched by name; the picture is not fetched. Needs `recipes:write`; fails with a message when the link is not allowed (see `recipes.import_allow_private_targets`), the page cannot be reached or has no readable recipe |
| `list_categories`, `list_labels` | The ids for the filters and for `categoryIds`; a category also has its `mealShare` (whole percent of a person's day one meal of it is, `null` when it is not a meal; admins set it in the web app) |
| `set_recipe_labels` | Your labels on a recipe |
| `mark_cooked`, `list_cooked`, `list_cooking_history`, `delete_cooked_entry` | The cooking log; `list_cooking_history` lists a time range (up to 62 days) for you or your household |
| `list_saved_recipes`, `save_recipe`, `unsave_recipe`, `request_public_recipe` | Saved recipes of other people |
| `rate_recipe`, `remove_rating` | Ratings |
| `discover`, `get_user_profile` | Public recipes of everyone else (not your own; the best rated first, or the best match with a search text) and public profiles |
| `report_content` | Reports a recipe, collection or profile to the admins |

### Foods (`recipes:read`, `recipes:write`)

Ingredients link to foods from the instance's food list (pictures, shopping list aisles, nutrition); most link on their own
by their names. `get_recipe` shows each ingredient's food in `ingredientFoods` (`chosen` tells a picked food from a matched one),
and the estimated nutrition in `nutrition` (null when too little of the recipe is linked; see the REST API docs).
To link the rest: `list_unlinked_ingredients`, then `search_foods` where no candidate fits, then `link_ingredient_foods`.

| Tool | What it does |
|---|---|
| `search_foods` | Foods for a search text `q` (in any language, `language` ranks), at most 20, with their name in each language they are translated into, aisle and parent |
| `list_unlinked_ingredients` | The ingredients of your own recipes that link to no food and are not set to "none", optionally of one recipe (`recipeId`), paged, each with its recipe, amount, unit and up to 3 candidate foods |
| `link_ingredient_foods` | Sets the food of some ingredients of a recipe you may change: `links` of `{ ingredientId, food }` with a food id, `"none"` or `"auto"` (match by the name again). Only those ingredients change; a food the name matches anyway stays automatic. Optional `baseUpdatedAt` |

### Collections (`recipes:read`, `recipes:write`)

| Tool | What it does |
|---|---|
| `list_collections`, `list_public_collections`, `get_collection`, `list_recipe_collections` | Your collections (also those of your household and the ones you saved), public ones (`q` searches the name, `ownerId` narrows to one user), one collection, the collections a recipe is in |
| `create_collection`, `update_collection`, `delete_collection` | Manage your collections (deleting one deletes its own picture too) |
| `add_recipe_to_collection`, `remove_recipe_from_collection`, `reorder_collection` | The recipes in a collection |
| `save_collection`, `unsave_collection` | Saved collections of other people |

Collections carry `hasCover` (the owner uploaded their own picture), `coverPosition` (the part of it that shows, in
percent) and `imageVersion`. The picture itself is uploaded, adjusted and removed in the app or through the API (see
[Which part of a cover shows](api.md#which-part-of-a-cover-shows)), not over MCP.

### Shopping list (`shopping_list:read`, `shopping_list:write`)

While you are in a household, this is the household's list.

| Tool | What it does |
|---|---|
| `get_shopping_list` | The list |
| `add_shopping_items`, `update_shopping_item`, `delete_shopping_item`, `set_shopping_items_checked` | Items you name yourself |
| `add_recipe_to_shopping_list`, `update_shopping_list_recipe`, `remove_recipe_from_shopping_list` | A recipe's ingredients, optionally scaled. Adding one needs `recipes:read` as well, as the answer holds its title and ingredients |
| `add_meal_plan_to_shopping_list` | The planned recipes of a range of dates. Needs `meal_plan:read` and `recipes:read` as well |
| `clear_checked_items`, `clear_shopping_list`, `restore_shopping_list` | Clear the list, and undo that |

### Meal plan (`meal_plan:read`, `meal_plan:write`)

While you are in a household, this is the household's plan.

| Tool | What it does |
|---|---|
| `get_meal_plan` | Slots and entries for a range of dates |
| `list_meal_plan_matches` | The recipes the rules allow for a slot of a day, the best to use up what was bought first. Those with a `server` are from another server or a source. Needs `recipes:read` as well |
| `add_meal_plan_entry`, `move_meal_plan_entry`, `update_meal_plan_entry`, `delete_meal_plan_entry`, `reroll_meal_plan_entry` | Entries: a recipe or a free text in a slot, with optional servings (what the shopping list starts at) and a note; `update_meal_plan_entry` changes those two. In a household a private recipe is refused; the description tells the AI to ask whether to share it and then change its visibility (needs `recipes:write`), not to plan its name as text |
| `fill_meal_plan` | Fills the free slots of a range from the plan's rules |
| `set_meal_plan_slots`, `update_meal_plan_settings` | Slots and settings |
| `list_meal_plan_rules`, `create_meal_plan_rule`, `update_meal_plan_rule`, `delete_meal_plan_rule` | The rules the fill uses. They follow everyone's diet and allergies unless a rule has `ignoreDietaryNeeds`, and pick from Discover when it has `includeDiscover` |
| `preview_meal_plan_rule` | Counts the recipes a rule would match (a read) |

### Household (`household:read`, `household:write`)

| Tool | What it does |
|---|---|
| `get_household`, `list_household_invites`, `list_received_household_invites` | The household (with its members' diets and allergies) and its invites |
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
| `get_nutrition_profile` | `profile:read` | Your daily needs for nutrition and the day worked out from them |
| `set_nutrition_profile`, `remove_nutrition_profile` | `profile:write` | Replace or remove them (`goalPercent` -20 to 20 in steps of 10: negative to lose, positive to gain, 0 to keep the weight; none with an own number) |
| `get_dietary_needs` | `profile:read` | Your diet and allergies |
| `set_dietary_needs` | `profile:write` | Replaces them; the household sees them, and the meal plan's rules follow them |
| `list_notifications`, `get_unread_notification_count`, `get_notification_preferences` | `notifications:read` | Your notifications |
| `mark_notification_read`, `mark_all_notifications_read`, `delete_notification`, `update_notification_preferences` | `notifications:write` | Change them |

### Admin (`admin:read`, `admin:write`)

Only admins see these tools, and only admins can create a key or allow a connection with the admin scopes (which must
have an expiry). Changing a user's role, creating sign-up invites and changing the instance settings are not here, and
REST refuses them to keys too. Otherwise a leaked key could open registration, make an account an admin and take over the
instance in the browser.

| Tool | What it does |
|---|---|
| `get_admin_overview` | The numbers of the admin dashboard |
| `list_reports`, `get_report` | The report queue: reported recipes, collections and profiles, with every report on them |
| `resolve_report`, `dismiss_report`, `make_reported_content_private` | Close reports, or make the reported public recipe or collection private (the owner can make it public again) |
| `list_unmatched_food_names` | Ingredient names of all recipes that match no food, most common first, with a suggested food (never which recipes; names only in private recipes once at least three people use them) |
| `add_food_spelling` | Adds a spelling (`id` of the food, `language`, `spelling`) to a food, so ingredients written that way link to it (in a language the food has no name in, it keeps the name it is shown by there); every recipe is matched again |
| `create_food` | Creates a food (`names` by language, one is enough, `aisle`, optional `parent`, `contains`, `units`, `density`, `nutrition`, `keepsDays`), as the admin area does |

Everything else in the admin area stays in the web app: instance settings, users and suspensions, invites, categories, labels,
backups and the log.

## Resources

- `recipe://format`: the JSON Schema of the recipe that `create_recipe` takes; `update_recipe` takes any subset of its fields.

## What the tools can reach

The tools call the same services as the REST API, as the user behind the key or connection. They see only what that user
may see (own recipes, the household's and public ones), and only admins get the admin tools.

Some things stay in the web app, because a key should never hand out a secret that grants access or do something that
cannot be undone:

- share links (a REST key reaches them only with the `share_links` scopes), the calendar feed, password reset links,
  household invite links and sign-up invites
- changing a user's role
- API keys, webhooks, the data export and deleting your account
- instance settings, users (suspending, deleting), invites, categories, labels, and backups and the log
