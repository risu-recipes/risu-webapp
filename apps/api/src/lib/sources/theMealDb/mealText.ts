import { parseIngredient } from "../../imports/parsing/ingredients";
import { plainText } from "../../imports/parsing/text";

/** "Step 1", "2." or "3)" in front of the text */
const stepNumber = /^(?:step\s*\d+\s*[.:)\-\u2013]?|\d+\s*[.:)](?!\d)|[\u25A2\u2022*\-])\s*/i;
const onlyNumber = /^(?:step\s*)?\d+$/i;
const maxHeading = 60;
/** Longer paragraphs are cut into steps of about this many characters, at the end of a sentence */
const longStep = 350;

function splitLong(text: string): string[] {
  if (text.length <= longStep) return [text];
  const steps: string[] = [];
  for (const sentence of text.split(/(?<=[.!?])\s+(?=[A-Z])/)) {
    const last = steps.at(-1);
    if (last !== undefined && last.length + sentence.length < longStep) steps[steps.length - 1] = `${last} ${sentence}`;
    else steps.push(sentence);
  }
  return steps;
}

interface StepGroup {
  name: string;
  steps: { id: string; text: string }[];
}

/** One text with line breaks, headings ("For the sauce:") and numbers, written by many people */
export function stepGroupsOf(instructions: string): StepGroup[] {
  const groups: StepGroup[] = [{ name: "", steps: [] }];
  let count = 0;
  for (const line of plainText(instructions).split("\n")) {
    const text = line.replace(stepNumber, "").trim();
    if (text === "" || onlyNumber.test(text)) continue;
    if (text.endsWith(":") && text.length <= maxHeading) {
      groups.push({ name: text.slice(0, -1).trim(), steps: [] });
      continue;
    }
    groups.at(-1)!.steps.push(...splitLong(text).map((step) => ({ id: `s${++count}`, text: step })));
  }
  return groups.filter((group) => group.steps.length > 0);
}

/** Stands where the name would be, as measures come without it */
const nameHere = "\uE000";

interface Measure {
  amount: number;
  unit: string;
  info?: string;
}

function readMeasure(text: string): Measure {
  const { name, amount, unit, info } = parseIngredient(`${text} ${nameHere}`);
  const rest = [name, info ?? ""].join(", ").replace(nameHere, "").replace(/^[\s,]+|[\s,]+$/g, "").replace(/\s+,/g, ",");
  return { amount, unit, ...(rest && { info: rest }) };
}

/** "1 small finely diced" is 1, "small finely diced"; "200g/7oz" is 200 g; "Pinch" is 1 pinch */
export function measureOf(measure: string): Measure {
  const text = measure
    .replace(/^(\d+(?:\.\d+)?\s*(?:kg|g|ml|l))\s*\/.*$/i, "$1")
    .replace(/\b(?:tblsps?|tbls)\b/gi, "tbsp")
    .trim();
  const found = readMeasure(text);
  if (found.amount > 0 || text === "") return found;
  const one = readMeasure(`1 ${text}`);
  return one.unit && !one.info ? one : found;
}
