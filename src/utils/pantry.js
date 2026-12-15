import { RECIPES } from '../data/recipes.js';

const KNOWN_INGREDIENTS = Array.from(new Set(RECIPES.flatMap(r => r.ingredients.map(i => i.name.toLowerCase()))));

const STOP_WORDS = new Set(['a','an','some','of','the','and','with','fresh','leftover','leftovers','cup','cups','tbsp','tsp','oz','lb','lbs','g','kg','ml','l','pack','pcs','pc','piece','pieces','bunch','can','cans','slice','slices']);

const SUBSTITUTIONS = {
  'greek yogurt': ['yogurt', 'sour cream'],
  'yogurt': ['greek yogurt'],
  'lemon': ['lime'],
  'lime': ['lemon'],
  'spinach': ['kale', 'mixed greens'],
  'chicken breast': ['chicken thighs', 'tofu'],
  'ground turkey': ['ground chicken', 'lentils'],
  'salmon fillet': ['canned tuna', 'tofu'],
  'parmesan': ['cheddar cheese'],
  'cheddar cheese': ['parmesan'],
  'butter': ['olive oil'],
  'milk': ['oat milk', 'soy milk'],
  'cream': ['greek yogurt', 'coconut milk'],
  'bread': ['tortillas'],
  'tortillas': ['bread'],
  'rice': ['quinoa', 'pasta'],
  'pasta': ['rice'],
  'canned tomatoes': ['fresh tomatoes'],
};

export function normalizeName(name) {
  return name.toLowerCase().trim().replace(/\s+/g, ' ');
}

export function parsePantryText(text) {
  if (!text || !text.trim()) return [];
  // split by new lines, commas, semicolons, bullets
  const rawParts = text
    .split(/[\n,;•\-*]+/)
    .map(s => s.trim())
    .filter(Boolean);

  const results = [];
  const seen = new Set();

  for (let part of rawParts) {
    let s = part.toLowerCase();
    s = s.replace(/\([^)]*\)/g, ' '); // remove parens
    s = s.replace(/[0-9]+([./][0-9]+)?/g, ' '); // remove numbers
    s = s.replace(/\b(x|about|around|approx)\b/g, ' ');
    s = s.replace(/[^a-z\s]/g, ' ');
    const tokens = s.split(/\s+/).filter(t => t && !STOP_WORDS.has(t));
    if (tokens.length === 0) continue;
    let name = tokens.join(' ').trim();
    if (!name || name.length < 2) continue;

    // try to map to a known ingredient
    const mapped = mapToKnown(name);
    const finalName = mapped || name;
    const norm = normalizeName(finalName);
    if (seen.has(norm)) continue;
    seen.add(norm);
    results.push({ name: norm, matched: !!mapped });
  }
  return results;
}

function mapToKnown(name) {
  const n = normalizeName(name);
  // exact
  if (KNOWN_INGREDIENTS.includes(n)) return n;
  // singular/plural
  if (n.endsWith('s') && KNOWN_INGREDIENTS.includes(n.slice(0, -1))) return n.slice(0, -1);
  if (KNOWN_INGREDIENTS.includes(n + 's')) return n + 's';
  // contains / contained
  for (const k of KNOWN_INGREDIENTS) {
    if (n === k) return k;
    if (n.includes(k) || k.includes(n)) return k;
  }
  // token overlap
  const nTokens = n.split(' ');
  let best = null;
  let bestScore = 0;
  for (const k of KNOWN_INGREDIENTS) {
    const kTokens = k.split(' ');
    const overlap = nTokens.filter(t => kTokens.includes(t)).length;
    const score = overlap / Math.max(nTokens.length, kTokens.length);
    if (score > bestScore) { bestScore = score; best = k; }
  }
  if (bestScore >= 0.5) return best;
  return null;
}

export function getSubstitutions(ingredientName, pantryItems) {
  const n = normalizeName(ingredientName);
  const pantrySet = new Set(pantryItems.map(normalizeName));
  const subs = SUBSTITUTIONS[n] || [];
  // also look up by partial key
  let extra = [];
  for (const [k, v] of Object.entries(SUBSTITUTIONS)) {
    if (n.includes(k) || k.includes(n)) extra = extra.concat(v);
  }
  const all = Array.from(new Set([...subs, ...extra]));
  return all.filter(s => pantrySet.has(normalizeName(s)));
}

export function getSuggestedSwaps(groceryGroups, pantryItems) {
  // suggest swaps for missing items where pantry has a substitute
  const suggestions = [];
  for (const group of groceryGroups) {
    for (const item of group.items) {
      const subs = getSubstitutions(item.name, pantryItems);
      if (subs.length > 0) {
        suggestions.push({ missing: item.name, useInstead: subs[0] });
      }
    }
  }
  return suggestions.slice(0, 6);
}
