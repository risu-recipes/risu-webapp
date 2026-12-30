# Recipe sources

An admin can bring recipes from outside Risu into Discover: those of TheMealDB, or of any website that offers them in the
format below. Nothing is read until an admin adds a source under Settings › Admin › Recipe sources.

## How it works

- The server reads the whole list once a day and keeps it. After a failure it tries again six hours later and keeps the
  recipes it had; the admin page shows what went wrong.
- What people type into the search is looked up in the kept list and never sent to a source.
- The recipes are only shown to people with an account. They can be read, planned, cooked and printed. "Copy"
  makes a private recipe of your own out of one.
- Every recipe names its source and links to the original where there is one.
- Pictures are not kept. The server passes them on, so the source does not learn who looks at them.
- Turning off "Show in Discover" hides the recipes and stops the daily update. Removing a source deletes its recipes from
  this server; copies people made stay, and planned meals keep theirs.
- API keys are stored encrypted and are sent only to the site they were entered for.

## TheMealDB

[TheMealDB](https://www.themealdb.com) has several hundred recipes in English. It needs an API key, which you get there.
Its test key is only meant for trying it out; read its terms before you use it for more.

Its recipes come without a time, a difficulty and servings. Filters for those leave them out, and amounts scale by 1×, 2×
and so on. Its categories for main dishes count as lunch and dinner.

## Offering your own recipes

Put a JSON file on a website and add its address as a source. For an address without a path, such as
`https://recipes.example.com`, Risu reads `/risu-recipes.json` there.

```json
{
  "format": "risu-recipes",
  "version": 1,
  "name": "Example Kitchen",
  "recipes": [
    {
      "id": "tomato-soup",
      "title": "Tomato soup",
      "language": "en",
      "description": "Ready in half an hour",
      "author": "Sam",
      "url": "/recipes/tomato-soup",
      "picture": "/pictures/tomato-soup.jpg",
      "categories": ["Lunch", "Soup"],
      "prepTime": 600,
      "cookingTime": 1200,
      "difficulty": 1,
      "amountsTo": { "amount": 4, "unit": "servings" },
      "ingredientCategories": [
        {
          "ingredients": [
            { "id": "tomatoes", "name": "Tomatoes", "amount": 800, "unit": "g" },
            { "id": "salt", "name": "Salt" }
          ]
        }
      ],
      "stepCategories": [
        {
          "steps": [
            { "id": "cook", "text": "Cook the tomatoes for 20 minutes.", "ingredientRefs": ["tomatoes"] }
          ]
        }
      ],
      "stepPictures": { "cook": "/pictures/tomato-soup-cook.jpg" },
      "updatedAt": "2026-12-30T10:00:00Z"
    }
  ],
  "next": "/risu-recipes-2.json"
}
```

| Field of a recipe | |
|---|---|
| `id`, `title`, `language` | Required. The id must stay the same, may hold letters, digits, `_` and `-`, up to 64 of them. The language is a code such as `en` or `pt-BR` |
| `prepTime`, `cookingTime` | Seconds |
| `difficulty` | 1 to 5; leave it out if you don't know it |
| `amountsTo` | What the recipe makes. Without it, amounts scale by 1×, 2× and so on |
| `ingredientCategories`, `stepCategories` | Groups, each with an optional `name`. Ids are unique within the recipe |
| `categories` | Names. Those a server has too count as its own there, so "Breakfast", "Lunch", "Dinner" and "Dessert" are worth setting |
| `url` | The recipe's page, linked as the original |
| `picture`, `stepPictures` | WebP, JPEG, PNG or AVIF, up to 4 MB. Step pictures go by step id |
| `sources` | Where the recipe comes from, a list of `name` and `url` |
| `note`, `author`, `createdAt`, `updatedAt` | Optional |

- Addresses may be relative to the file.
- `next` leads to the rest of a long list, on the same site. Up to 100 files of 32 MB and 10,000 recipes are read,
  as long as these take up no more than 64 MB. A recipe can have up to 256 KB.
- Unknown fields are ignored. A recipe that does not fit the format is left out; the others still appear.
- Each file has to be complete within `sources.timeout_seconds`, and the whole list within 100 seconds. A key entered for
  the source is sent as `Authorization: Bearer <key>`.
- The address has to be `https://` on the internet, unless
  [`sources.allow_insecure_targets`](configuration.md#integrations) is on.
