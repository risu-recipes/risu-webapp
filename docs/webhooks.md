# Webhooks

Every user can register up to 10 webhooks in the settings (`/api/v1/webhooks`, session only; API keys cannot manage them).
We send a signed `POST` with a JSON body to the URL when something changes. Turn the feature off with `webhooks.enabled`;
which targets are allowed is described under `webhooks.allow_private_targets` in [configuration](configuration.md).

## Events

Events only concern the webhook owner's own data, and payloads carry no more than ids and what is needed to fetch the rest.

| Event | `data` |
|---|---|
| `recipe.created`, `recipe.updated`, `recipe.deleted` | `recipes`: a list of `{ id, title, visibility }` (the owner's recipes), also for a single one. Changing or deleting many recipes at once sends one event with all that really changed, or one per 500. `recipe.updated` also comes when the cover or a step picture is added or removed, or another part of the cover is chosen; ratings send nothing |
| `recipe.cooked` | `id` (recipe), `title`, `cookedAt` |
| `shopping_list.changed` | `id` (list), `version`, `scope` (`user` or `household`; all household members get it, without item details) |
| `meal_plan.changed` | `id` (plan), `scope` |
| `ping` | `id` (webhook), `message`; only from the test button |

Recipes that arrive through "Import from a file" (`POST /api/v1/me/imports/:id/run`) send **no** `recipe.created`, and
the cooking history that comes with them no `recipe.cooked`: one import can bring hundreds of recipes. A receiver that
mirrors the recipes reads the list again after an import (`GET /api/v1/recipes`); a later change to an imported recipe
sends `recipe.updated` as for any other. A meal plan and shopping list that an import replaces do send
`meal_plan.changed` and `shopping_list.changed`. A copy of a recipe and a recipe saved from a website link are created
like any other and send `recipe.created`.

Body: `{ "event": "recipe.created", "occurredAt": "2026-12-16T12:00:00.000Z", "data": { "recipes": [{ "id": "...", "title": "Pancakes", "visibility": "private" }] } }`

## Verifying a request

Headers: `X-Webhook-Event`, `X-Webhook-Id` (delivery id, the same on every retry), `X-Webhook-Timestamp` (unix seconds) and
`X-Webhook-Signature`: `sha256=` and the hex HMAC-SHA256 of `<timestamp>.<raw body>`, keyed with the webhook's secret
(shown once when creating the webhook or regenerating it). Compare in constant time and refuse timestamps more than 5
minutes old. Reference: `apps/api/src/test/verifySignature.ts`.

## Delivery

Any 2xx answer is a success; redirects are not followed and count as failures. A failed delivery is retried after 10 s,
1 min, 5 min and 30 min (5 attempts in total) and survives a restart. After 10 failed deliveries in a row the webhook
switches itself off (`active: false`, `disabledReason: "failures"`) and its owner gets a "webhook paused" notification (in the app by default, by email if turned on; it names the host only); switching it on again resets that. The latest 20
deliveries per webhook (status, duration, error) are kept and returned with `GET /api/v1/webhooks/:id`. Webhooks of banned
users are paused. `POST /api/v1/webhooks/:id/test` sends a ping once, without retries, and works 10 times a minute per user (`429` with `Retry-After` above that, while `auth.rate_limit.enabled` is on). When the server stops, deliveries
in flight get up to 5 seconds to finish; whatever is not done by then stays queued and is sent after the restart.

## Why was nothing sent?

Look at the latest deliveries of the webhook in the settings first.

**There is a delivery, and it failed:**

| In the API | What happened |
|---|---|
| `timeout` | The receiver did not answer in time |
| `network_error` | The connection was refused or broke off |
| `unresolvable` | The host name was not found from the server |
| `blocked_target` | The address is in a private network, as Home Assistant at home is. An admin allows it with `webhooks.allow_private_targets` (see [configuration](configuration.md)) |
| `webhook_disabled` | The webhook was switched off, by hand or after 10 failures in a row, before this one was sent |
| a status such as 404 | The receiver answered, but not with a 2xx |

**There is no delivery:** the webhook is off or paused, the event is not ticked, its owner is suspended, webhooks are off for
the server (`webhooks.enabled`), or the recipes came from an import of a file, which sends no `recipe.created` (see "Events"). With `server.log_level: debug` the log has a line "Webhook event" for every event, with how
many webhooks took it.
