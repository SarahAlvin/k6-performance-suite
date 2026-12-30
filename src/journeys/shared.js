// Helpers shared by the journeys.

/** Random pause between steps (seconds), so virtual users don't move in lockstep. */
export const thinkTime = (min = 1, max = 3) => min + Math.random() * (max - min);

const EXCLUDABLE = ['Pepperoni', 'Bacon', 'Mushrooms', 'Olives', 'Anchovies'];

/** Varied recommendation requests, like different people with different tastes. */
export function randomRestrictions() {
  const minNumberOfToppings = 1 + Math.floor(Math.random() * 2);
  return {
    maxCaloriesPerSlice: 600 + Math.floor(Math.random() * 600),
    mustBeVegetarian: Math.random() < 0.3,
    excludedIngredients: EXCLUDABLE.filter(() => Math.random() < 0.2),
    excludedTools: [],
    maxNumberOfToppings: minNumberOfToppings + 2 + Math.floor(Math.random() * 3),
    minNumberOfToppings,
  };
}
