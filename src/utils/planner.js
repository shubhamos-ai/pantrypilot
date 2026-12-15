import { RECIPES } from '../data/recipes.js';

function normalize(name) {
  return name.toLowerCase().trim();
}

function pantryHas(pantrySet, ingredientName) {
  const n = normalize(ingredientName);
  // direct match or simple plural/singular fuzzy
  if (pantrySet.has(n)) return true;
  if (n.endsWith('s') && pantrySet.has(n.slice(0, -1))) return true;
  if (pantrySet.has(n + 's')) return true;
  // partial match for things like "bell pepper" vs "pepper"
  for (const p of pantrySet) {
    if (n.includes(p) || p.includes(n)) return true;
  }
  return false;
}

export function scoreRecipe(recipe, pantryItems, prefs) {
  const pantrySet = new Set(pantryItems.map(normalize));
  const total = recipe.ingredients.length;
  let have = 0;
  for (const ing of recipe.ingredients) {
    if (pantryHas(pantrySet, ing.name)) have++;
  }
  const pantryScore = total === 0 ? 0 : have / total;

  // dietary filter hard fail
  if (prefs.diet === 'vegetarian' && !recipe.tags.includes('vegetarian')) return -1;
  if (prefs.diet === 'vegan' && !recipe.tags.includes('vegan')) return -1;
  if (prefs.diet === 'gluten-free' && !recipe.tags.includes('gluten-free')) return -1;

  // time preference
  let timeScore = 1;
  if (prefs.maxTime && recipe.time > prefs.maxTime) timeScore = 0.4;

  // budget preference
  let budgetScore = 1;
  if (prefs.budget === 'low') budgetScore = recipe.costPerServing <= 2.5 ? 1 : 0.6;
  if (prefs.budget === 'medium') budgetScore = recipe.costPerServing <= 4 ? 1 : 0.7;
  if (prefs.budget === 'high') budgetScore = 1;

  // small randomness for variety (seeded by day index externally)
  return pantryScore * 0.6 + timeScore * 0.2 + budgetScore * 0.2;
}

export function generatePlan(pantryItems, prefs, days = 7) {
  const meals = ['breakfast', 'lunch', 'dinner'];
  const usedByMeal = { breakfast: new Set(), lunch: new Set(), dinner: new Set() };
  const plan = [];

  for (let d = 0; d < days; d++) {
    const day = { dayIndex: d, meals: {} };
    for (const meal of meals) {
      const candidates = RECIPES.filter(r => r.meal === meal)
        .map(r => ({ recipe: r, score: scoreRecipe(r, pantryItems, prefs) }))
        .filter(x => x.score >= 0)
        .sort((a, b) => {
          // prefer unused, then score, then slight day-based rotation
          const aUsed = usedByMeal[meal].has(a.recipe.id) ? 1 : 0;
          const bUsed = usedByMeal[meal].has(b.recipe.id) ? 1 : 0;
          if (aUsed !== bUsed) return aUsed - bUsed;
          // rotate by day for variety
          const aRot = ((parseInt(a.recipe.id.slice(1), 10) + d) % 7);
          const bRot = ((parseInt(b.recipe.id.slice(1), 10) + d) % 7);
          return (b.score - a.score) || (aRot - bRot);
        });

      const pick = candidates[0]?.recipe || RECIPES.find(r => r.meal === meal);
      day.meals[meal] = pick.id;
      usedByMeal[meal].add(pick.id);
      // allow reuse after we've cycled through most
      const poolSize = RECIPES.filter(r => r.meal === meal).length;
      if (usedByMeal[meal].size >= poolSize) usedByMeal[meal].clear();
    }
    plan.push(day);
  }
  return plan;
}

export function getRecipeById(id) {
  return RECIPES.find(r => r.id === id);
}

export function buildGroceryList(plan, pantryItems) {
  const pantrySet = new Set(pantryItems.map(normalize));
  const map = new Map();

  for (const day of plan) {
    for (const mealKey of ['breakfast', 'lunch', 'dinner']) {
      const recipe = getRecipeById(day.meals[mealKey]);
      if (!recipe) continue;
      for (const ing of recipe.ingredients) {
        const key = normalize(ing.name);
        if (pantryHas(pantrySet, ing.name)) continue;
        const existing = map.get(key);
        if (existing) {
          // combine amounts if same unit
          if (existing.unit === ing.unit) {
            existing.amount += ing.amount;
          } else {
            existing.amountText = `${existing.amount} ${existing.unit} + ${ing.amount} ${ing.unit}`;
            existing.amount = null;
          }
        } else {
          map.set(key, {
            name: ing.name,
            amount: ing.amount,
            unit: ing.unit,
            category: ing.category || 'Other',
            checked: false,
          });
        }
      }
    }
  }

  // group by category
  const groups = {};
  for (const item of map.values()) {
    const cat = item.category || 'Other';
    if (!groups[cat]) groups[cat] = [];
    groups[cat].push(item);
  }
  // sort categories in a friendly order
  const order = ['Produce', 'Protein', 'Dairy & Eggs', 'Bakery', 'Pantry', 'Frozen', 'Other'];
  return order
    .filter(c => groups[c])
    .map(c => ({ category: c, items: groups[c].sort((a, b) => a.name.localeCompare(b.name)) }));
}

export function computeStats(plan, pantryItems) {
  const pantrySet = new Set(pantryItems.map(normalize));
  let totalCost = 0;
  let totalTime = 0;
  let totalMeals = 0;
  let pantryUsed = 0;
  let totalIngredients = 0;

  for (const day of plan) {
    for (const mealKey of ['breakfast', 'lunch', 'dinner']) {
      const recipe = getRecipeById(day.meals[mealKey]);
      if (!recipe) continue;
      totalMeals++;
      totalCost += recipe.costPerServing * 2; // assume 2 servings
      totalTime += recipe.time;
      for (const ing of recipe.ingredients) {
        totalIngredients++;
        if (pantryHas(pantrySet, ing.name)) pantryUsed++;
      }
    }
  }

  const pantryCoverage = totalIngredients ? Math.round((pantryUsed / totalIngredients) * 100) : 0;
  const wasteSaved = Math.round(pantryUsed * 0.35 * 10) / 10; // rough estimate: each pantry item used saves ~$0.35 waste
  return {
    totalCost: Math.round(totalCost),
    totalTime,
    totalMeals,
    pantryCoverage,
    wasteSaved,
    avgCostPerMeal: totalMeals ? (totalCost / totalMeals).toFixed(2) : '0.00',
  };
}

export function pickTonight(pantryItems, prefs) {
  const candidates = RECIPES
    .map(r => ({ recipe: r, score: scoreRecipe(r, pantryItems, prefs) }))
    .filter(x => x.score >= 0)
    .sort((a, b) => b.score - a.score);
  // prefer dinner/lunch that is quick
  const quick = candidates.find(x => x.recipe.time <= 25 && (x.recipe.meal === 'dinner' || x.recipe.meal === 'lunch'));
  return (quick || candidates[0])?.recipe || RECIPES[0];
}
