import { useState } from "react";
import { type Draft, type Row, local } from "../records";
import {
  calculate,
  convertMeasure,
  hasSample,
  foodDraft,
  foodSchema,
  ingredient,
  labels,
  mealDraft,
  nutrients,
  qualities,
  recipeDraft,
  recipeSchema,
  serving,
  states,
  type Food,
  type Ingredient,
  type Recipe,
} from "./domain";
import { FactsList, FoodSource, foodLabel } from "./details";

type Submit = (data: Draft) => Promise<void>;
const numeric = (n: number | null | undefined) =>
  n != null && Number.isFinite(n) ? n : "";

export function FoodEditor({
  previous,
  today,
  submit,
}: {
  previous?: Row;
  today: string;
  submit: Submit;
}) {
  const [food, setFood] = useState<Food>(
    () =>
      previous?.data.food ?? {
        name: "",
        brand: "",
        source: "",
        state: "As sold",
        quality: "User-entered",
        unit: "g",
        basis: 100,
        values: {
          kcal: null,
          protein: null,
          carbs: null,
          fat: null,
          fibre: null,
          sodium: null,
          calcium: null,
        },
      },
  );
  const portion = food.portion ?? { name: "", size: NaN };
  const change = (attrs: Partial<Food>) =>
    setFood({
      ...food,
      ...(food.quality === "Verified by me" && { quality: "User-entered" }),
      ...attrs,
    });
  const parsed = foodSchema.safeParse(food);
  return (
    <>
      <p>
        Use one label or measured preparation. Keep raw and cooked values
        separate. Leave unknown nutrients blank.
      </p>
      <label>
        Food name
        <input
          data-start
          maxLength={100}
          required
          value={food.name}
          onChange={(e) => change({ name: e.target.value })}
        />
      </label>
      <div className="pair">
        <label>
          Brand (optional)
          <input
            maxLength={80}
            value={food.brand}
            onChange={(e) => change({ brand: e.target.value })}
          />
        </label>
        <label>
          Preparation
          <select
            value={food.state}
            onChange={(e) => change({ state: e.target.value as Food["state"] })}
          >
            {states.map((state) => (
              <option key={state}>{state}</option>
            ))}
          </select>
        </label>
      </div>
      <label>
        Source
        <input
          maxLength={300}
          required
          placeholder="Package label, reference or estimate"
          value={food.source}
          onChange={(e) => change({ source: e.target.value })}
        />
      </label>
      <div className="pair">
        <label>
          Label amount
          <input
            type="number"
            inputMode="decimal"
            min={0.01}
            max={100000}
            required
            step="any"
            value={numeric(food.basis)}
            onChange={(e) => change({ basis: e.target.valueAsNumber })}
          />
        </label>
        <label>
          Label unit
          <select
            value={food.unit}
            onChange={(e) => change({ unit: e.target.value as Food["unit"] })}
          >
            <option>g</option>
            <option>ml</option>
          </select>
        </label>
      </div>
      <div className="nutritionInputs">
        {nutrients.map((n) => (
          <label key={n}>
            {labels[n][0]} ({labels[n][1]})
            <input
              type="number"
              min={0}
              max={1000000}
              step="any"
              inputMode="decimal"
              placeholder="Unknown"
              value={numeric(food.values[n])}
              onChange={(e) =>
                change({
                  values: {
                    ...food.values,
                    [n]: e.target.value === "" ? null : e.target.valueAsNumber,
                  },
                })
              }
            />
          </label>
        ))}
      </div>
      <p className="fine">
        Optional household portion. Measure your own katori, glass, piece or
        scoop; the app never assumes its size.
      </p>
      <div className="pair">
        <label>
          Portion name
          <input
            maxLength={36}
            placeholder="e.g. katori"
            required={!!food.portion}
            value={portion.name}
            onChange={(e) =>
              change({
                portion:
                  e.target.value || Number.isFinite(portion.size)
                    ? { ...portion, name: e.target.value }
                    : undefined,
              })
            }
          />
        </label>
        <label>
          Portion size ({food.unit})
          <input
            type="number"
            step="any"
            inputMode="decimal"
            min={0.01}
            max={100000}
            required={!!food.portion}
            value={numeric(portion.size)}
            onChange={(e) =>
              change({
                portion:
                  e.target.value || portion.name
                    ? { ...portion, size: e.target.valueAsNumber }
                    : undefined,
              })
            }
          />
        </label>
      </div>
      <label>
        Confidence
        <select
          value={food.quality}
          onChange={(e) =>
            change({ quality: e.target.value as Food["quality"] })
          }
        >
          {qualities.map((q) => (
            <option key={q}>{q}</option>
          ))}
        </select>
      </label>
      {previous && (
        <p className="fine">
          Only this catalogue entry changes. Existing recipes and meal logs
          retain their own copies.
        </p>
      )}
      <button
        type="button"
        className="primary wide"
        disabled={!parsed.success}
        onClick={() =>
          parsed.success &&
          submit(foodDraft(parsed.data, previous?.data.day ?? today))
        }
      >
        Save food
      </button>
    </>
  );
}

function Ingredients({
  items,
  foods,
  change,
}: {
  items: Ingredient[];
  foods: Food[];
  change: (next: Ingredient[]) => void;
}) {
  const replace = (index: number, next: Ingredient) =>
    change(items.map((item, i) => (i === index ? next : item)));
  const options = foods.map((food, i) => (
    <option key={i} value={i}>
      {foodLabel(food)} · {food.basis} {food.unit}
    </option>
  ));
  return (
    <>
      {hasSample(items) && (
        <p className="backupStatus">
          Synthetic example · these are test numbers, not reference food data.
        </p>
      )}
      {items.map((item, i) => {
        const { food, quantity, measure } = item;
        return (
          <section className="ingredientLine" key={i}>
            <strong>{food.name}</strong>
            <p className="fine">
              {[food.brand, food.state, food.quality]
                .filter(Boolean)
                .join(" · ")}
            </p>
            <div className="pair">
              <label>
                Quantity {i + 1}
                <input
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min={0}
                  max={100000}
                  required
                  value={numeric(quantity)}
                  onChange={(e) =>
                    replace(i, { ...item, quantity: e.target.valueAsNumber })
                  }
                />
              </label>
              <label>
                Measure {i + 1}
                <select
                  value={measure}
                  onChange={(e) =>
                    replace(
                      i,
                      convertMeasure(
                        item,
                        e.target.value as Ingredient["measure"],
                      ),
                    )
                  }
                >
                  <option value="base">{food.unit}</option>
                  {food.portion && (
                    <option value="portion">
                      {food.portion.name} ({food.portion.size} {food.unit})
                    </option>
                  )}
                </select>
              </label>
            </div>
            <details>
              <summary>Source and substitutions</summary>
              <FoodSource food={food} />
              {foods.length > 0 && (
                <label>
                  Replace ingredient {i + 1}
                  <select
                    value=""
                    onChange={(e) =>
                      replace(i, ingredient(foods[Number(e.target.value)]))
                    }
                  >
                    <option value="" disabled>
                      Choose a replacement
                    </option>
                    {options}
                  </select>
                </label>
              )}
              <button
                type="button"
                className="sub wide"
                onClick={() => change(items.filter((_, j) => j !== i))}
              >
                Remove {food.name}
              </button>
            </details>
          </section>
        );
      })}
      {foods.length > 0 ? (
        <label>
          Add ingredient
          <select
            value=""
            disabled={items.length >= 50}
            onChange={(e) =>
              change([...items, ingredient(foods[Number(e.target.value)])])
            }
          >
            <option value="" disabled>
              Choose a food
            </option>
            {options}
          </select>
        </label>
      ) : (
        !items.length && <p>Add a food to your local catalogue first.</p>
      )}
    </>
  );
}

export type EditPanel = {
  kind: "Meal" | "Recipe" | "Food";
  previous?: Row;
  source?: Row;
  example?: Recipe;
};

export function RecipeEditor({
  panel,
  foods,
  day,
  today,
  submit,
}: {
  panel: EditPanel;
  foods: Food[];
  day: string;
  today: string;
  submit: Submit;
}) {
  const { previous, source, example } = panel;
  const isMeal = panel.kind === "Meal";
  const initialMeal = previous?.data.meal;
  const saved = previous?.data.recipe ?? example;
  const singleFood = source?.data.food;
  const [origin] = useState(
    () =>
      initialMeal?.recipe ??
      (source?.data.recipe
        ? { name: source.data.recipe.name, revision: source.rev }
        : undefined),
  );
  const [draft, setDraft] = useState<Recipe>(() => ({
    name:
      saved?.name ??
      initialMeal?.name ??
      source?.data.recipe?.name ??
      singleFood?.name ??
      "",
    type: saved?.type ?? "Recipe",
    yield: saved?.yield ?? 1,
    ingredients:
      saved?.ingredients ??
      initialMeal?.ingredients ??
      (source?.data.recipe
        ? serving(source.data.recipe).ingredients
        : singleFood
          ? [ingredient(singleFood)]
          : []),
  }));
  const [date, pick] = useState(previous?.data.day ?? day);
  const [time, clock] = useState(() =>
    previous ? (previous.data.time ?? "") : day === today ? local()[1] : "",
  );
  const [count, setCount] = useState(initialMeal?.servings ?? 1);
  const [consent, approve] = useState(false);
  const change = (attrs: Partial<Recipe>) => {
    setDraft({ ...draft, ...attrs });
    approve(false);
  };
  const recipe = recipeSchema.safeParse(draft);
  const valid =
    recipe.success &&
    (!isMeal ||
      (!!date &&
        date >= "1900-01-01" &&
        date <= today &&
        count >= 0.01 &&
        count <= 1000));
  const permission = isMeal || !previous || consent;
  const totals =
    valid &&
    (isMeal ? calculate(draft.ingredients, count) : serving(draft).totals);
  function save() {
    if (!valid || !permission) return;
    if (!isMeal) return submit(recipeDraft(draft, previous?.data.day ?? today));
    const meal = serving(draft, count);
    if (origin) meal.recipe = origin;
    return submit(mealDraft(meal, date, time || null));
  }
  return (
    <>
      <p>
        {isMeal
          ? "Edit just this meal. Quantities below are for one serving; saved recipes stay unchanged."
          : "Enter the whole batch and how many servings it makes. A saved meal can be logged again in one tap."}
      </p>
      {origin && (
        <p className="fine">
          Based on {origin.name} · v{origin.revision}
        </p>
      )}
      <label>
        {isMeal ? "Meal name" : "Recipe name"}
        <input
          data-start
          required
          maxLength={100}
          value={draft.name}
          onChange={(e) => change({ name: e.target.value })}
        />
      </label>
      {isMeal ? (
        <>
          <div className="pair">
            <label>
              Meal date
              <input
                type="date"
                required
                min="1900-01-01"
                max={today}
                value={date}
                onChange={(e) => {
                  pick(e.target.value);
                  clock("");
                }}
              />
            </label>
            <label>
              Time (IST)
              <input
                type="time"
                value={time}
                onChange={(e) => clock(e.target.value)}
              />
            </label>
          </div>
          <label>
            Servings eaten
            <input
              type="number"
              inputMode="decimal"
              min={0.01}
              max={1000}
              step="any"
              required
              value={numeric(count)}
              onChange={(e) => setCount(e.target.valueAsNumber)}
            />
          </label>
        </>
      ) : (
        <div className="pair">
          <label>
            Save as
            <select
              value={draft.type}
              onChange={(e) =>
                change({ type: e.target.value as Recipe["type"] })
              }
            >
              <option>Recipe</option>
              <option>Saved meal</option>
            </select>
          </label>
          <label>
            Makes (servings)
            <input
              type="number"
              min={1}
              max={1000}
              required
              value={numeric(draft.yield)}
              onChange={(e) => change({ yield: e.target.valueAsNumber })}
            />
          </label>
        </div>
      )}
      <Ingredients
        items={draft.ingredients}
        foods={foods}
        change={(ingredients) => change({ ingredients })}
      />
      {totals && (
        <>
          <p>{isMeal ? "This meal" : "Per serving"}</p>
          <FactsList values={totals} />
        </>
      )}
      {previous && !isMeal && (
        <label className="reviewItem">
          <input
            type="checkbox"
            checked={consent}
            onChange={(e) => approve(e.target.checked)}
          />
          I approve changing this saved recipe or meal. Past logs stay
          unchanged.
        </label>
      )}
      {!valid && (
        <p className="fine">
          Give it a name, use positive amounts and include at least one
          ingredient.
        </p>
      )}
      <button
        type="button"
        className="primary wide"
        disabled={!valid || !permission}
        onClick={save}
      >
        {isMeal ? "Save meal" : "Save recipe"}
      </button>
    </>
  );
}
