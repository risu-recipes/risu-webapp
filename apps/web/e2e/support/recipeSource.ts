import type { AddressInfo } from "node:net";
import { createServer } from "node:http";
import { solidPng } from "./png";

export interface RecipeSource {
  address: string;
  close: () => void;
}

/** A website that offers recipes in the Risu source format; every picture they name is there */
export async function startRecipeSource(name: string, recipes: { picture?: string }[]): Promise<RecipeSource> {
  const pictures = new Set(recipes.map(({ picture }) => `/${picture}`));
  const server = createServer((request, response) => {
    if (request.url === "/risu-recipes.json") {
      response.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify({ format: "risu-recipes", version: 1, name, recipes }));
    } else if (pictures.has(request.url ?? "")) {
      response.writeHead(200, { "Content-Type": "image/png" }).end(solidPng(64));
    } else {
      response.writeHead(404).end();
    }
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return { address: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, close: () => server.close() };
}
