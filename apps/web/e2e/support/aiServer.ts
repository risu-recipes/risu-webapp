import type { Server } from "node:http";
import { createServer } from "node:http";

export const aiRecipe = {
  title: "Grandma's lentil soup",
  description: "",
  language: "en",
  servings: { amount: 4, unit: "servings" },
  prepMinutes: 15,
  cookMinutes: 30,
  difficulty: "easy",
  categories: [],
  ingredientGroups: [{
    name: "",
    ingredients: [
      { id: "lentils", name: "Brown lentils", amount: 250, unit: "g", scales: true, note: "" },
      { id: "carrots", name: "Carrots", amount: 2, unit: "", scales: true, note: "diced" },
    ],
  }],
  stepGroups: [{ name: "", steps: [{ text: "Dice the vegetables and fry them in a little oil.", ingredientIds: ["carrots"] }, { text: "Add the lentils and simmer until soft.", ingredientIds: ["lentils"] }] }],
  note: "",
  source: "",
};

export interface AiServer {
  address: string;
  /** What the app asked after the test question, as JSON text */
  questions: string[];
  /** The next answers, first in, first out */
  answers: unknown[];
  close: () => Promise<void>;
}

/** Speaks the OpenAI format like Ollama does. Without a waiting answer it sees the blue test picture. */
export async function startAiServer(port: number): Promise<AiServer> {
  const questions: string[] = [];
  const answers: unknown[] = [];
  const server: Server = createServer((request, response) => {
    let body = "";
    request.on("data", (chunk: Uint8Array) => (body += new TextDecoder().decode(chunk)));
    request.on("end", () => {
      response.setHeader("content-type", "application/json");
      if (request.url === "/v1/models") {
        response.end(JSON.stringify({ data: [{ id: "test-model" }] }));
        return;
      }
      if (answers.length > 0) questions.push(body);
      const content = JSON.stringify(answers.shift() ?? { color: "blue" });
      response.end(JSON.stringify({ choices: [{ finish_reason: "stop", message: { content } }] }));
    });
  });
  await new Promise<void>((resolve) => server.listen(port, "127.0.0.1", resolve));
  return { address: `http://127.0.0.1:${port}/v1`, questions, answers, close: () => new Promise((resolve) => server.close(() => resolve())) };
}
