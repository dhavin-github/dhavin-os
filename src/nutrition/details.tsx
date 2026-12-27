import type { Draft } from "../records";
import {
  amountInBase,
  hasSample,
  labels,
  nutrients,
  serving,
  type Facts,
  type Food,
} from "./domain";

export function foodLabel(food: Food) {
  return [food.name, food.brand, food.state, food.quality]
    .filter(Boolean)
    .join(" · ");
}

const display = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 3 });
function readable(value: number) {
  return value > 0 && value < 0.001 ? "<0.001" : display.format(value);
}
export function FactsList({ values }: { values: Facts }) {
  return (
    <dl className="nutritionFacts">
      {nutrients.map((n) => {
        const [label, unit] = labels[n];
        const value = values[n];
        return (
          <div key={n}>
            <dt>{label}</dt>
            <dd>{value === null ? "Unknown" : readable(value) + " " + unit}</dd>
          </div>
        );
      })}
    </dl>
  );
}
export function FoodSource({ food }: { food: Food }) {
  return (
    <>
      <p className="fine">
        {foodLabel(food)}
        <br />
        Source: {food.source}
      </p>
      <p className="fine">
        Per {food.basis} {food.unit}
        {food.portion &&
          " · 1 " +
            food.portion.name +
            " = " +
            food.portion.size +
            " " +
            food.unit}
      </p>
      <FactsList values={food.values} />
    </>
  );
}
export function NutritionDetails({ data }: { data: Draft }) {
  const { food, recipe, meal } = data;
  if (food) return <FoodSource food={food} />;
  if (!meal && !recipe) return null;
  const items = (meal ?? recipe!).ingredients;
  return (
    <>
      {meal?.recipe && (
        <p className="fine">
          Based on {meal.recipe.name} · v{meal.recipe.revision}
        </p>
      )}
      {recipe && (
        <p className="fine">
          {recipe.type} · Makes {recipe.yield} · Per serving
        </p>
      )}
      {hasSample(items) && (
        <p className="fine">Synthetic example · not for dietary use</p>
      )}
      <FactsList values={meal?.totals ?? serving(recipe!).totals} />
      <details>
        <summary>
          {meal ? "Ingredients per serving" : "Ingredients per batch"}
        </summary>
        {items.map((i, index) => (
          <details key={index}>
            <summary>
              {i.food.name} · {readable(amountInBase(i))} {i.food.unit}
            </summary>
            <FoodSource food={i.food} />
          </details>
        ))}
      </details>
    </>
  );
}
