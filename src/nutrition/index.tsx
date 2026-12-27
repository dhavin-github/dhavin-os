import { useRef, useState } from "react";
import { Modal } from "../controls";
import { formatDate, local, type Draft, type Row } from "../records";
import {
  dayTotals,
  mealDraft,
  sampleShake,
  serving,
  hasSample,
} from "./domain";
import { FoodEditor, RecipeEditor, type EditPanel } from "./Editors";
import { FactsList, FoodSource, NutritionDetails } from "./details";
import "./nutrition.css";

export { NutritionDetails };

type Props = {
  entries: Row[];
  today: string;
  save: (data: Draft, previous?: Row) => Promise<void>;
  edit?: Row;
  onEdited: () => void;
};
export function Nutrition({ entries, today, save, edit, onEdited }: Props) {
  const [date, pick] = useState<string>();
  const [current, show] = useState<EditPanel>();
  const [error, warn] = useState("");
  const [busy, lock] = useState(false);
  const [filter, search] = useState("");
  const submitting = useRef(false);
  const day = date ?? today;
  const validDay = day >= "1900-01-01" && day <= today;
  const meals = entries.filter((r) => r.data.meal && r.data.day === day);
  const values = dayTotals(meals.map((r) => r.data.meal!));
  const recipes = entries.filter((r) => r.data.recipe);
  const foods = entries.filter((r) => r.data.food);
  const panel: EditPanel | undefined =
    edit &&
    (edit.data.kind === "Food" ||
      edit.data.kind === "Recipe" ||
      edit.data.kind === "Meal")
      ? { kind: edit.data.kind, previous: edit }
      : current;
  const matching = (row: Row) =>
    row.data.text.toLowerCase().includes(filter.trim().toLowerCase());
  const open = (next: EditPanel) => {
    warn("");
    show(next);
  };
  function close() {
    warn("");
    show(undefined);
    if (edit) onEdited();
  }
  async function submit(data: Draft) {
    if (submitting.current) return;
    submitting.current = true;
    lock(true);
    warn("");
    try {
      await save(data, panel?.previous);
      if (data.kind === "Meal") pick(data.day);
      else search("");
      close();
    } catch (e) {
      warn(
        e instanceof Error && e.name === "Error"
          ? e.message
          : "Could not save. Review the amounts and try again.",
      );
    } finally {
      submitting.current = false;
      lock(false);
    }
  }
  return (
    <section className="nutrition">
      <div className="nutritionActions">
        <label>
          View meals for
          <input
            type="date"
            min="1900-01-01"
            max={today}
            value={day}
            onChange={(e) => pick(e.target.value)}
          />
        </label>
        <button
          className="primary"
          disabled={!validDay || !foods.length}
          onClick={() => open({ kind: "Meal" })}
        >
          Log a meal
        </button>
      </div>
      {!panel && error && <p role="alert">{error}</p>}
      {!validDay ? (
        <p role="alert">Choose today or an earlier date.</p>
      ) : values ? (
        <section className="nutritionJournal" aria-label="Nutrition totals">
          <h2>{day === today ? "Today" : formatDate(day)}</h2>
          <FactsList values={values} />
          {meals.some((r) => hasSample(r.data.meal!.ingredients)) && (
            <p className="fine">
              Includes synthetic values · not for dietary use.
            </p>
          )}
          <p className="fine">
            Unknown means at least one ingredient lacks a value.
          </p>
          {meals.map((row) => {
            const meal = row.data.meal!;
            return (
              <div key={row.id} className="nutritionRow">
                <div>
                  <strong>{meal.name}</strong>
                  <p className="fine">
                    {row.data.time && row.data.time + " IST · "}
                    {meal.servings}{" "}
                    {meal.servings === 1 ? "serving" : "servings"}
                  </p>
                </div>
                <button
                  className="sub"
                  aria-label={"Edit meal " + meal.name}
                  onClick={() => open({ kind: "Meal", previous: row })}
                >
                  Edit meal
                </button>
                <details>
                  <summary>Serving details</summary>
                  <NutritionDetails data={row.data} />
                </details>
              </div>
            );
          })}
        </section>
      ) : (
        <p className="empty">
          No meals logged for this date. Add a food or log a saved recipe.
        </p>
      )}
      <div className="sectionHead">
        <h2>Recipes &amp; saved meals</h2>
        <button
          className="sub"
          disabled={!foods.length}
          onClick={() => open({ kind: "Recipe" })}
        >
          New recipe
        </button>
      </div>
      {(filter || recipes.length + foods.length > 4) && (
        <input
          type="search"
          aria-label="Search recipes and foods"
          placeholder="Search recipes and foods"
          value={filter}
          onChange={(e) => search(e.target.value)}
        />
      )}
      {!recipes.length && (
        <div>
          <p>
            Add your own ingredients below, or try a synthetic recipe. Only save
            test data in this preview.
          </p>
          <button
            className="sub"
            onClick={() => open({ kind: "Recipe", example: sampleShake() })}
          >
            Try sample shake
          </button>
        </div>
      )}
      {recipes.filter(matching).map((row) => {
        const recipe = row.data.recipe!;
        return (
          <div className="nutritionRow" key={row.id}>
            <div>
              <strong>{recipe.name}</strong>
              <p className="fine">
                {recipe.type} · Makes {recipe.yield}
                {hasSample(recipe.ingredients) && " · Synthetic"}
              </p>
            </div>
            <div className="nutritionActions">
              <button
                className="primary"
                disabled={busy || !validDay}
                aria-label={"Log one serving of " + recipe.name}
                onClick={() =>
                  submit(
                    mealDraft(
                      serving(recipe, 1, row.rev),
                      day,
                      day === today ? local()[1] : null,
                    ),
                  )
                }
              >
                Log one
              </button>
              <button
                className="sub"
                aria-label={"Adjust serving of " + recipe.name}
                onClick={() => open({ kind: "Meal", source: row })}
              >
                Adjust serving
              </button>
              <button
                className="sub"
                aria-label={"Edit recipe " + recipe.name}
                onClick={() => open({ kind: "Recipe", previous: row })}
              >
                Edit recipe
              </button>
            </div>
            <details>
              <summary>Recipe details</summary>
              <NutritionDetails data={row.data} />
            </details>
          </div>
        );
      })}
      <div className="sectionHead">
        <h2>Foods</h2>
        <button className="sub" onClick={() => open({ kind: "Food" })}>
          Add food
        </button>
      </div>
      {!foods.length && (
        <p>
          Start with a label or measured ingredient. Add raw and cooked foods
          separately.
        </p>
      )}
      {foods.filter(matching).map((row) => {
        const food = row.data.food!;
        return (
          <div className="nutritionRow" key={row.id}>
            <div>
              <strong>{food.name}</strong>
              <p className="fine">
                {[food.brand, food.state, food.quality]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </div>
            <div className="nutritionActions">
              <button
                className="sub"
                aria-label={"Log food " + food.name}
                onClick={() => open({ kind: "Meal", source: row })}
              >
                Log food
              </button>
              <button
                className="sub"
                aria-label={"Edit food " + food.name}
                onClick={() => open({ kind: "Food", previous: row })}
              >
                Edit food
              </button>
            </div>
            <details>
              <summary>Label and portions</summary>
              <FoodSource food={food} />
            </details>
          </div>
        );
      })}
      {!!filter && ![...foods, ...recipes].some(matching) && (
        <p>No matching items. Try another search.</p>
      )}
      {panel && (
        <Modal
          title={
            panel.kind === "Food"
              ? panel.previous
                ? "Edit food"
                : "Add food"
              : panel.kind === "Recipe"
                ? panel.previous
                  ? "Edit recipe"
                  : "New recipe"
                : panel.previous
                  ? "Edit meal"
                  : "Log a meal"
          }
          close={() => {
            if (!busy) close();
          }}
        >
          <fieldset
            key={panel.previous?.op ?? panel.kind}
            className="nutritionForm"
            disabled={busy}
          >
            {panel.kind === "Food" ? (
              <FoodEditor
                previous={panel.previous}
                today={today}
                submit={submit}
              />
            ) : (
              <RecipeEditor
                panel={panel}
                foods={foods.map((r) => r.data.food!)}
                day={validDay ? day : today}
                today={today}
                submit={submit}
              />
            )}
            {error && <p role="alert">{error}</p>}
          </fieldset>
        </Modal>
      )}
    </section>
  );
}
