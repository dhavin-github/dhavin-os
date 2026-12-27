import { z } from "zod";
import type { Draft, Row } from "../records";

export const labels = {
  kcal: ["Energy", "kcal"],
  protein: ["Protein", "g"],
  carbs: ["Carbohydrates", "g"],
  fat: ["Fat", "g"],
  fibre: ["Fibre", "g"],
  sodium: ["Sodium", "mg"],
  calcium: ["Calcium", "mg"],
} as const;
export type Nutrient = keyof typeof labels;
export const nutrients = Object.keys(labels) as Nutrient[];
const nonNegative = z.number().nonnegative();
const facts = z.record(z.enum(nutrients), nonNegative.nullable());
export type Facts = z.infer<typeof facts>;
const title = z.string().trim().min(1).max(100);
const amount = z.number().min(0.01).max(100_000);
export const states = ["As sold", "Raw", "Cooked"] as const;
export const qualities = [
  "User-entered",
  "Estimated",
  "Verified by me",
  "Synthetic",
] as const;
export const foodSchema = z.strictObject({
  name: title,
  brand: z.string().trim().max(80),
  state: z.enum(states),
  source: z.string().trim().min(1).max(300),
  quality: z.enum(qualities),
  unit: z.enum(["g", "ml"]),
  basis: amount,
  portion: z
    .strictObject({ name: z.string().trim().min(1).max(36), size: amount })
    .optional(),
  values: facts.refine((v) =>
    nutrients.every((n) => v[n] === null || v[n] <= 1_000_000),
  ),
});
export type Food = z.infer<typeof foodSchema>;

// A recipe and a serving both *own* their ingredient data. No subsequent
// edit to a label or named recipe can change an old calculation.
const ingredientSchema = z
  .strictObject({
    food: foodSchema,
    quantity: z.number().positive().max(100_000),
    measure: z.enum(["base", "portion"]),
  })
  .refine((v) => v.measure === "base" || v.food.portion !== undefined);
export type Ingredient = z.infer<typeof ingredientSchema>;
const ingredients = z.array(ingredientSchema).min(1).max(50);
const servings = z.number().min(0.01).max(1000);
export const recipeSchema = z.strictObject({
  name: title,
  type: z.enum(["Recipe", "Saved meal"]),
  yield: z.number().int().min(1).max(1000),
  ingredients,
});
export type Recipe = z.infer<typeof recipeSchema>;

export function amountInBase({ quantity, measure, food }: Ingredient) {
  if (measure === "base") return quantity;
  if (!food.portion) throw Error("This ingredient has no measured portion.");
  return quantity * food.portion.size;
}

export function convertMeasure(
  item: Ingredient,
  measure: Ingredient["measure"],
): Ingredient {
  if (measure === item.measure) return item;
  if (!item.food.portion) throw Error("No measured portion for this food.");
  return {
    ...item,
    measure,
    quantity:
      amountInBase(item) / (measure === "base" ? 1 : item.food.portion.size),
  };
}

export function hasSample(items: Ingredient[]) {
  return items.some((i) => i.food.quality === "Synthetic");
}

// A blank label field is not zero. Never display a known subtotal as the
// whole amount of that nutrient. Round only the aggregate, not each ingredient.
function sum(parts: { values: Facts; scale: number }[]): Facts {
  const result = {} as Facts;
  for (const key of nutrients) {
    let total: number | null = 0;
    for (const { values, scale } of parts) {
      const value = values[key];
      if (value === null) {
        total = null;
        break;
      }
      total += value * scale;
    }
    result[key] = total === null ? null : Number(total.toFixed(6));
  }
  return result;
}
function aggregate(items: Ingredient[], count: number) {
  return sum(
    items.map((item) => ({
      values: item.food.values,
      scale: (amountInBase(item) / item.food.basis) * count,
    })),
  );
}
export function calculate(items: Ingredient[], count = 1) {
  return aggregate(ingredients.parse(items), servings.parse(count));
}
export const mealSchema = z
  .strictObject({
    name: title,
    ingredients,
    servings,
    recipe: z
      .strictObject({ name: title, revision: z.int().positive() })
      .optional(),
    totals: facts,
  })
  .refine((meal) => {
    // Zod may continue to this refinement after a nested check failed.
    if (
      meal.ingredients.some((i) => i.measure === "portion" && !i.food.portion)
    )
      return false;
    const computed = aggregate(meal.ingredients, meal.servings);
    return nutrients.every((n) => computed[n] === meal.totals[n]);
  }, "The saved totals do not match this serving.");
export type Meal = z.infer<typeof mealSchema>;

export function dayTotals(meals: Meal[]) {
  if (!meals.length) return undefined;
  return sum(meals.map((meal) => ({ values: meal.totals, scale: 1 })));
}

export function ingredient(food: Food): Ingredient {
  return food.portion
    ? { food, quantity: 1, measure: "portion" }
    : { food, quantity: food.basis, measure: "base" };
}
export function serving(
  recipe: Recipe,
  count = 1,
  revision?: number,
  extras: Ingredient[] = [],
): Meal {
  const base = recipeSchema.parse(recipe);
  const items = [
    ...base.ingredients.map((i) => ({
      ...i,
      quantity: i.quantity / base.yield,
    })),
    ...extras,
  ];
  return mealSchema.parse({
    name: base.name,
    ...(revision && { recipe: { name: base.name, revision } }),
    servings: count,
    ingredients: items,
    totals: calculate(items, count),
  });
}

export function foodDraft(food: Food, day: string): Draft {
  return {
    kind: "Food",
    food: foodSchema.parse(food),
    text: [food.name, food.brand, food.state].filter(Boolean).join(" · "),
    topic: "",
    day,
    time: null,
  };
}
export function recipeDraft(recipe: Recipe, day: string): Draft {
  return {
    kind: "Recipe",
    recipe: recipeSchema.parse(recipe),
    text: recipe.name + (hasSample(recipe.ingredients) ? " · Synthetic" : ""),
    topic: "",
    day,
    time: null,
  };
}
export function mealDraft(
  meal: Meal,
  day: string,
  time: string | null = null,
): Draft {
  const energy = meal.totals.kcal;
  const names = meal.ingredients.map((i) => i.food.name).join(", ");
  const text = [
    meal.name + (hasSample(meal.ingredients) ? " · Synthetic" : ""),
    meal.servings + " serving" + (meal.servings === 1 ? "" : "s"),
    energy === null ? "Energy unknown" : energy + " kcal",
    names,
  ].join(" · ");
  return {
    kind: "Meal",
    meal: mealSchema.parse(meal),
    text,
    topic: "",
    day,
    time,
  };
}

// Resolve only an unambiguous saved recipe; a whole banana is not a
// universal gram weight. Reuse the recipe's measured piece, or a single
// explicitly measured local banana record. Never fall back to fixtures.
export function shakeDraft(
  entries: Row[],
  day: string,
  extraBanana: boolean,
): Draft | undefined {
  const matches = entries.filter(
    (r) => r.data.recipe?.name.toLowerCase() === "usual shake",
  );
  if (matches.length !== 1) return;
  const { data, rev } = matches[0];
  const recipe = data.recipe!;
  const extras: Ingredient[] = [];
  if (extraBanana) {
    const isPiece = (f: Food) =>
      f.name.toLowerCase() === "banana" &&
      /^(piece|banana|whole|fruit)$/i.test(f.portion?.name ?? "");
    const inside = recipe.ingredients.map((i) => i.food).filter(isPiece);
    const candidates = inside.length
      ? inside
      : entries.flatMap((r) =>
          r.data.food && isPiece(r.data.food) ? [r.data.food] : [],
        );
    if (candidates.length !== 1 || recipe.ingredients.length >= 50) return;
    extras.push(ingredient(candidates[0]));
  }
  return mealDraft(serving(recipe, 1, rev, extras), day);
}

// Deliberately contrived arithmetic for the opt-in walkthrough. These
// values are NOT reference food data. Never seed a profile with them.
export function sampleShake(): Recipe {
  const sample: Food = {
    name: "Sample base",
    brand: "",
    state: "As sold",
    source: "Synthetic arithmetic fixture · not for dietary use",
    quality: "Synthetic",
    unit: "ml",
    basis: 100,
    portion: { name: "glass", size: 100 },
    values: {
      kcal: 100,
      protein: 5,
      carbs: 15,
      fat: 2,
      fibre: 0,
      sodium: null,
      calcium: null,
    },
  };
  const banana: Food = {
    ...sample,
    name: "Banana",
    state: "Raw",
    unit: "g",
    portion: { name: "piece", size: 100 },
    values: {
      kcal: 20,
      protein: 0,
      carbs: 5,
      fat: 0,
      fibre: 1,
      sodium: null,
      calcium: null,
    },
  };
  return {
    name: "Usual shake",
    type: "Recipe",
    yield: 1,
    ingredients: [ingredient(sample), ingredient(banana)],
  };
}
