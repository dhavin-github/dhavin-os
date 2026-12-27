import { expect, it } from "vitest";
import { type Row } from "../src/records";
import {
  type Food,
  type Ingredient,
  amountInBase,
  calculate,
  convertMeasure,
  dayTotals,
  foodSchema,
  mealSchema,
  recipeSchema,
  recipeDraft,
  sampleShake,
  serving,
  shakeDraft,
} from "../src/nutrition/domain";

// Engine fixtures are deliberately synthetic, not reference food values.
const date = "2025-05-03";
const food: Food = {
  name: "Test grain",
  brand: "Test",
  state: "Cooked",
  unit: "g",
  basis: 40,
  source: "Test label",
  quality: "User-entered",
  portion: { name: "katori", size: 80 },
  values: {
    kcal: 50,
    protein: 10,
    fat: 0,
    carbs: 2,
    fibre: 1.5,
    sodium: 2,
    calcium: null,
  },
};
const line: Ingredient = { food, quantity: 0.75, measure: "portion" };
const row = (recipe = sampleShake()): Row => ({
  id: crypto.randomUUID(),
  op: crypto.randomUUID(),
  rev: 2,
  created: date + "T12:00:00Z",
  updated: date + "T12:00:00Z",
  source: "Correction",
  active: true,
  original: recipe.name,
  data: recipeDraft(recipe, date),
});

it("uses only the selected food's measured household conversion and label basis", () => {
  expect(amountInBase(line)).toBe(60);
  const grams = convertMeasure(line, "base");
  expect(grams.quantity).toBe(60);
  expect(convertMeasure(grams, "portion")).toEqual(line);
  expect(calculate([grams])).toEqual(calculate([line]));
  expect(calculate([line])).toEqual({
    kcal: 75,
    protein: 15,
    fat: 0,
    carbs: 3,
    fibre: 2.25,
    sodium: 3,
    calcium: null,
  });
  const raw: Ingredient = {
    ...line,
    measure: "base",
    quantity: 40,
    food: { ...food, state: "Raw", values: { ...food.values, protein: 2 } },
  };
  expect(calculate([line, raw], 2).protein).toBe(34);
  expect(() =>
    calculate([{ ...line, food: { ...food, portion: undefined } }]),
  ).toThrow();
});

it("scales recipe yields and fractional servings without mutating ingredients", () => {
  const recipe = {
    ...sampleShake(),
    ingredients: [structuredClone(line)],
    yield: 3,
  };
  const meal = serving(recipe, 1.5);
  expect(meal.totals.kcal).toBe(37.5);
  expect(meal.ingredients[0].quantity).toBe(0.25);
  recipe.ingredients[0].food.values.kcal = 55;
  expect(meal.ingredients[0].food.values.kcal).toBe(50);
  expect(mealSchema.parse(meal).totals.kcal).toBe(37.5);
});

it("keeps unknowns local to each nutrient, including day totals, and distinguishes zero from missing", () => {
  const first = serving({ ...sampleShake(), ingredients: [line] });
  const second = serving({
    ...sampleShake(),
    ingredients: [
      {
        ...line,
        food: {
          ...food,
          values: { ...food.values, protein: null, calcium: 10 },
        },
      },
    ],
  });
  expect(dayTotals([])).toBeUndefined();
  expect(dayTotals([first, second])).toMatchObject({
    protein: null,
    calcium: null,
    kcal: 150,
    fat: 0,
  });
});

it("rejects unsupported units, unbounded amounts and falsified calculation snapshots", () => {
  const meal = serving(sampleShake());
  for (const invalid of [
    { ...food, basis: 0 },
    { ...food, unit: "kg" },
    { ...food, source: " " },
    { ...food, values: { ...food.values, kcal: -1 } },
    { ...food, portion: { name: "cup", size: Infinity } },
  ])
    expect(foodSchema.safeParse(invalid).success).toBe(false);
  expect(recipeSchema.safeParse({ ...sampleShake(), yield: 0 }).success).toBe(
    false,
  );
  for (const invalid of [
    { ...meal, servings: -2 },
    { ...meal, ingredients: [] },
    { ...meal, totals: { ...meal.totals, kcal: 0 } },
    { ...meal, ingredients: [{ ...line, quantity: 1e100 }] },
  ])
    expect(mealSchema.safeParse(invalid).success).toBe(false);
});

it("A03: adds one measured banana only to this serving, pinning the old recipe and food", () => {
  const saved = row();
  const before = structuredClone(saved);
  const plain = shakeDraft([saved], date, false)!;
  const extra = shakeDraft([saved], date, true)!;
  expect(extra.kind).toBe("Meal");
  expect(extra.day).toBe(date);
  expect(extra.text).toContain("Synthetic");
  expect(extra.meal!.totals.kcal).toBe(plain.meal!.totals.kcal! + 20);
  expect(extra.meal!.recipe).toEqual({ name: "Usual shake", revision: 2 });
  expect(extra.meal!.ingredients.at(-1)).toMatchObject({
    quantity: 1,
    measure: "portion",
    food: { name: "Banana" },
  });
  expect(saved).toEqual(before);
  saved.data.recipe!.ingredients[0].food.values.kcal = 999;
  expect(extra.meal!.ingredients[0].food.values.kcal).not.toBe(999);
  expect(mealSchema.parse(JSON.parse(JSON.stringify(extra.meal)))).toEqual(
    extra.meal,
  );
});

it("requires clarification for missing or ambiguous recipes and unmeasured extras", () => {
  const plain = row({ ...sampleShake(), ingredients: [line] });
  expect(shakeDraft([], date, false)).toBeUndefined();
  expect(shakeDraft([row(), row()], date, true)).toBeUndefined();
  expect(shakeDraft([plain], date, true)).toBeUndefined();
  expect(shakeDraft([plain], date, false)).toBeDefined();
});

it("substituting a catalogue item leaves the original meal, recipe and label unchanged", () => {
  const recipe = sampleShake();
  const original = serving(recipe);
  const copy = structuredClone(original);
  const changed = { ...copy, ingredients: [line, copy.ingredients[1]] };
  // A stale nutrient snapshot is never accepted when just the ingredients change.
  expect(mealSchema.safeParse(changed).success).toBe(false);
  const refresh = mealSchema.parse({
    ...changed,
    totals: calculate(changed.ingredients),
  });
  expect(refresh.totals.kcal).toBe(95);
  expect(refresh.ingredients[0].food.source).toBe("Test label");
  expect(original.totals.kcal).toBe(120);
  expect(recipe).toEqual(sampleShake());
  expect(line.quantity).toBe(0.75);
});
