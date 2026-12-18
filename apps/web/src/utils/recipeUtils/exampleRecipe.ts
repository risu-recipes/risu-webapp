export const getExampleRecipeJson = (): string => `{
  "title": "Example Recipe",
  "description": "A short description of the dish",
  "categoryIds": [],
  "categories": [],
  "difficulty": 1,
  "rating": 0,
  "prepTime": 600,
  "cookingTime": 900,
  "ingredientCategories": [
    {
      "name": "Main",
      "ingredients": [
        {
          "id": "ex-ing-1",
          "name": "Flour",
          "amount": 200,
          "unit": "g",
          "scales": true
        },
        {
          "id": "ex-ing-2",
          "name": "Water",
          "amount": 100,
          "unit": "ml",
          "scales": true,
          "info": "lukewarm"
        }
      ]
    },
    {
      "name": "Topping",
      "ingredients": [
        {
          "id": "ex-ing-3",
          "name": "Salt",
          "amount": 5,
          "unit": "g",
          "scales": true
        },
        {
          "id": "ex-ing-4",
          "name": "Olive oil",
          "amount": 2,
          "unit": "tbsp",
          "scales": false
        }
      ]
    }
  ],
  "amountsTo": { "amount": 4, "unit": "servings" },
  "stepCategories": [
    {
      "name": "Preparation",
      "steps": [
        {
          "text": "Mix flour and water in a bowl.",
          "ingredientRefs": ["ex-ing-1", "ex-ing-2"]
        },
        {
          "text": "Add salt and knead.",
          "ingredientRefs": ["ex-ing-3"]
        }
      ]
    },
    {
      "name": "Finishing",
      "steps": [
        {
          "text": "Drizzle with olive oil before serving.",
          "ingredientRefs": ["ex-ing-4"]
        },
        {
          "text": "Bake at 180°C for 30 minutes.",
          "ingredientRefs": []
        }
      ]
    }
  ],
  "sources": [
    { "name": "Marcel Paa", "url": "https://www.marcelpaa.com/example-recipe" }
  ],
  "note": ""
}`;
