import { useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import './App.css';

gsap.registerPlugin(ScrollTrigger);
import { RECIPES, PANTRY_STAPLES } from './data/recipes.js';
import { generatePlan, buildGroceryList, computeStats, getRecipeById, pickTonight } from './utils/planner.js';
import { parsePantryText, getSuggestedSwaps, normalizeName } from './utils/pantry.js';

const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const MEAL_LABELS = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner' };
const MEAL_ICONS = { breakfast: '🌅', lunch: '☀️', dinner: '🌙' };

const DEFAULT_PANTRY = ['eggs', 'rice', 'olive oil', 'garlic', 'onion', 'pasta', 'salt'];
const DEFAULT_PREFS = { diet: 'none', budget: 'medium', maxTime: 35 };

function loadState() {
  try {
    const raw = localStorage.getItem('pantrypilot_v1');
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function saveState(state) {
  try {
    localStorage.setItem('pantrypilot_v1', JSON.stringify(state));
  } catch {
    // ignore
  }
}

function formatAmount(item) {
  if (item.amountText) return item.amountText;
  const amt = Number.isInteger(item.amount) ? item.amount : Number(item.amount.toFixed(2));
  return `${amt} ${item.unit}`;
}

function scaleAmount(amount, mult) {
  const v = amount * mult;
  if (Number.isInteger(v)) return v;
  return Number(v.toFixed(2));
}

function capitalize(s) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function calcStreak(history) {
  const days = new Set((history?.cookedDates || []).filter(Boolean));
  if (days.size === 0) return 0;
  // count consecutive days ending today or yesterday
  let streak = 0;
  let cursor = new Date();
  // allow starting from yesterday if today not cooked yet
  const t = todayKey();
  if (!days.has(t)) {
    cursor.setDate(cursor.getDate() - 1);
  }
  for (let i = 0; i < 60; i++) {
    const key = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}-${String(cursor.getDate()).padStart(2, '0')}`;
    if (days.has(key)) { streak++; cursor.setDate(cursor.getDate() - 1); }
    else break;
  }
  return streak;
}

export default function App() {
  const saved = loadState();
  const rootRef = useRef(null);
  const [pantryInput, setPantryInput] = useState('');
  const [magicText, setMagicText] = useState('');
  const [pantryItems, setPantryItems] = useState(saved?.pantryItems || DEFAULT_PANTRY);
  const [prefs, setPrefs] = useState(saved?.prefs || DEFAULT_PREFS);
  const [plan, setPlan] = useState(() => saved?.plan || generatePlan(DEFAULT_PANTRY, DEFAULT_PREFS));
  const [checked, setChecked] = useState(saved?.checked || {});
  const [cooked, setCooked] = useState(saved?.cooked || {});
  const [impactHistory, setImpactHistory] = useState(saved?.impactHistory || { cookedDates: [], plansGenerated: 0, moneySaved: 0 });
  const [activeDay, setActiveDay] = useState(0);
  const [notice, setNotice] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [selectedMeal, setSelectedMeal] = useState(null); // {dayIndex, mealKey}
  const [servingsMult, setServingsMult] = useState(1);

  useEffect(() => {
    saveState({ pantryItems, prefs, plan, checked, cooked, impactHistory });
  }, [pantryItems, prefs, plan, checked, cooked, impactHistory]);

  useEffect(() => {
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) {
      document.querySelectorAll('.reveal').forEach(el => el.classList.add('visible'));
      return;
    }
    const ctx = gsap.context(() => {
      // hero entrance
      gsap.from('.hero-copy > *', { y: 28, opacity: 0, duration: 0.8, stagger: 0.1, ease: 'power3.out', delay: 0.1 });
      gsap.from('.hero-visual', { y: 36, opacity: 0, duration: 1, ease: 'power3.out', delay: 0.25 });
      gsap.from('.floating-note-a', { x: 20, opacity: 0, duration: 0.8, ease: 'power3.out', delay: 0.8 });
      gsap.from('.floating-note-b', { x: -20, opacity: 0, duration: 0.8, ease: 'power3.out', delay: 0.95 });

      // scroll reveals
      gsap.utils.toArray('.reveal').forEach((el) => {
        gsap.to(el, {
          opacity: 1, y: 0, duration: 0.8, ease: 'power3.out',
          scrollTrigger: { trigger: el, start: 'top 85%', once: true }
        });
      });

      // stagger meal cards
      gsap.utils.toArray('.day-column').forEach((col) => {
        gsap.from(col.querySelectorAll('.meal-card'), {
          y: 16, opacity: 0, duration: 0.5, stagger: 0.06, ease: 'power2.out',
          scrollTrigger: { trigger: col, start: 'top 85%', once: true }
        });
      });

      // grocery groups
      gsap.from('.grocery-group', {
        y: 20, opacity: 0, duration: 0.6, stagger: 0.08, ease: 'power2.out',
        scrollTrigger: { trigger: '.grocery-groups', start: 'top 85%', once: true }
      });

      // impact bars
      gsap.from('.impact-bar-fill', {
        scaleX: 0, transformOrigin: 'left center', duration: 0.9, stagger: 0.06, ease: 'power2.out',
        scrollTrigger: { trigger: '.impact-bars', start: 'top 85%', once: true }
      });

      // stat numbers pop
      gsap.from('.stat', {
        y: 14, opacity: 0, duration: 0.5, stagger: 0.08, ease: 'power2.out',
        scrollTrigger: { trigger: '.stats-grid', start: 'top 85%', once: true }
      });
    }, rootRef);
    return () => ctx.revert();
  }, []);

  // close drawer on Escape
  useEffect(() => {
    function onKey(e) { if (e.key === 'Escape') setSelectedMeal(null); }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const groceryGroups = useMemo(() => buildGroceryList(plan, pantryItems), [plan, pantryItems]);
  const stats = useMemo(() => computeStats(plan, pantryItems), [plan, pantryItems]);
  const tonight = useMemo(() => pickTonight(pantryItems, prefs), [pantryItems, prefs]);
  const swapSuggestions = useMemo(() => getSuggestedSwaps(groceryGroups, pantryItems), [groceryGroups, pantryItems]);

  const pantryCoverageWidth = `${stats.pantryCoverage}%`;
  const streak = useMemo(() => calcStreak(impactHistory), [impactHistory]);
  const cookedCount = Object.values(cooked).filter(Boolean).length;

  function showNotice(msg) {
    setNotice(msg);
    window.clearTimeout(showNotice._t);
    showNotice._t = window.setTimeout(() => setNotice(''), 2400);
  }

  function addPantryItem(raw) {
    const val = normalizeName(raw);
    if (!val) return;
    if (pantryItems.some(p => normalizeName(p) === val)) {
      setPantryInput('');
      showNotice(`"${val}" is already in your pantry.`);
      return;
    }
    setPantryItems((prev) => {
      if (prev.some(p => normalizeName(p) === val)) return prev;
      return [...prev, val];
    });
    setPantryInput('');
  }

  function removePantryItem(item) {
    setPantryItems((prev) => prev.filter((p) => p !== item));
  }

  function addStaples() {
    setPantryItems((prev) => {
      const next = [...prev];
      for (const s of PANTRY_STAPLES) if (!next.includes(s)) next.push(s);
      return next;
    });
    showNotice('Staples added to your pantry.');
  }

  function handleMagicAdd() {
    const parsed = parsePantryText(magicText);
    if (parsed.length === 0) {
      showNotice('Could not detect items. Try separating with commas or new lines.');
      return;
    }
    const names = Array.from(new Set(parsed.map(p => normalizeName(p.name)).filter(Boolean)));
    let addedCount = 0;
    setPantryItems((prev) => {
      const next = [...prev];
      const existing = new Set(prev.map(normalizeName));
      for (const name of names) {
        if (!existing.has(name)) { next.push(name); existing.add(name); addedCount++; }
      }
      return next;
    });
    setMagicText('');
    showNotice(`Detected ${names.length} item${names.length === 1 ? '' : 's'}. Added any new ones to your pantry.`);
  }

  function handleGenerate() {
    const newPlan = generatePlan(pantryItems, prefs, 7);
    setPlan(newPlan);
    setChecked({});
    // track impact
    setImpactHistory((prev) => ({
      ...prev,
      plansGenerated: (prev.plansGenerated || 0) + 1,
      moneySaved: Number(((prev.moneySaved || 0) + stats.wasteSaved).toFixed(2)),
    }));
    showNotice('Your week is planned!');
    document.getElementById('plan')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function swapMeal(dayIndex, mealKey) {
    setPlan((prev) => {
      const next = prev.map((d) => ({ ...d, meals: { ...d.meals } }));
      const currentId = next[dayIndex].meals[mealKey];
      const candidates = RECIPES.filter((r) => r.meal === mealKey);
      const currentIdx = candidates.findIndex((r) => r.id === currentId);
      const offset = (currentIdx + 1) % candidates.length;
      next[dayIndex].meals[mealKey] = candidates[offset].id;
      return next;
    });
  }

  function openMeal(dayIndex, mealKey) {
    setSelectedMeal({ dayIndex, mealKey });
    setServingsMult(1);
  }

  function closeDrawer() {
    setSelectedMeal(null);
  }

  function toggleCooked(dayIndex, mealKey) {
    const key = `${dayIndex}-${mealKey}`;
    const wasCooked = !!cooked[key];
    setCooked((prev) => ({ ...prev, [key]: !prev[key] }));
    if (!wasCooked) {
      const tk = todayKey();
      setImpactHistory((prev) => {
        const dates = new Set(prev.cookedDates || []);
        dates.add(tk);
        return { ...prev, cookedDates: Array.from(dates) };
      });
      showNotice('Nice! Meal marked as cooked.');
    } else {
      showNotice('Meal unmarked.');
    }
  }

  function toggleChecked(key) {
    setChecked((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  function clearChecked() {
    setChecked({});
  }

  function copyGroceryList() {
    const lines = [];
    for (const group of groceryGroups) {
      lines.push(`\n${group.category.toUpperCase()}`);
      for (const item of group.items) {
        const key = `${group.category}:${item.name}`;
        const mark = checked[key] ? '[x]' : '[ ]';
        lines.push(`${mark} ${capitalize(item.name)} — ${formatAmount(item)}`);
      }
    }
    const text = `PantryPilot Grocery List${lines.join('\n')}\n`;
    navigator.clipboard?.writeText(text).then(
      () => showNotice('Grocery list copied to clipboard.'),
      () => showNotice('Could not copy. You can still select the list manually.')
    );
  }

  function scrollTo(id) {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setMobileMenuOpen(false);
  }

  const totalGroceryItems = groceryGroups.reduce((n, g) => n + g.items.length, 0);
  const checkedCount = Object.values(checked).filter(Boolean).length;

  const selectedRecipe = selectedMeal ? getRecipeById(plan[selectedMeal.dayIndex]?.meals[selectedMeal.mealKey]) : null;
  const selectedCooked = selectedMeal ? !!cooked[`${selectedMeal.dayIndex}-${selectedMeal.mealKey}`] : false;

  // weekly impact numbers
  const weeklyBudget = stats.totalCost;
  const estimatedFullPrice = Math.round(weeklyBudget / Math.max(0.3, (1 - stats.pantryCoverage / 100 * 0.5)));
  const moneySavedWeek = Math.max(0, estimatedFullPrice - weeklyBudget);

  return (
    <div className="app" ref={rootRef}>
      {/* Header */}
      <header className="site-header">
        <div className="container header-inner">
          <a className="brand" href="#" onClick={(e) => { e.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>
            <span className="brand-mark" aria-hidden="true">
              <svg viewBox="0 0 32 32" width="28" height="28" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M7 21.5C7 16.5 9.5 13 13 10.5C14.5 9.4 15.5 7.8 16 6C16.5 7.8 17.5 9.4 19 10.5C22.5 13 25 16.5 25 21.5C25 24.5 22.5 27 19 27H13C9.5 27 7 24.5 7 21.5Z" fill="#2F6B4F" fillOpacity="0.18" stroke="#2F6B4F" strokeWidth="1.5"/>
                <path d="M16 14V23M13 20L16 23L19 20" stroke="#2F6B4F" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                <circle cx="11.5" cy="18" r="1" fill="#E8834A"/>
                <circle cx="20.5" cy="17" r="1" fill="#E8834A"/>
              </svg>
            </span>
            <span className="brand-name">PantryPilot</span>
          </a>
          <button className="mobile-menu-toggle" aria-label="Open menu" aria-expanded={mobileMenuOpen} onClick={() => setMobileMenuOpen(v => !v)}>
            <span></span><span></span>
          </button>
          <nav className={`main-nav ${mobileMenuOpen ? 'open' : ''}`}>
            <button className="nav-link" onClick={() => scrollTo('planner')}>Planner</button>
            <button className="nav-link" onClick={() => scrollTo('plan')}>This week</button>
            <button className="nav-link" onClick={() => scrollTo('grocery')}>Grocery list</button>
            <button className="nav-link" onClick={() => scrollTo('impact')}>Impact</button>
            <button className="btn btn-primary btn-sm nav-cta" onClick={() => scrollTo('planner')}>Plan my week</button>
          </nav>
        </div>
      </header>

      {/* Hero */}
      <section className="hero">
        <div className="hero-bg" aria-hidden="true">
          <span className="blob blob-a"></span>
          <span className="blob blob-b"></span>
        </div>
        <div className="container hero-inner">
          <div className="hero-copy">
            <p className="eyebrow">
              <span className="eyebrow-line" aria-hidden="true"></span>
              Your pantry, your plan
            </p>
            <h1 className="hero-title">
              Turn what you <span className="highlight-word">already have</span> into meals you'll love.
            </h1>
            <p className="hero-lead">
              PantryPilot builds a smart weekly meal plan around the ingredients in your kitchen,
              then writes your grocery list for you. Less waste, less stress, better dinners.
            </p>
            <div className="hero-actions">
              <button className="btn btn-primary" onClick={() => scrollTo('planner')}>
                <span>Plan my week</span>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>
              </button>
              <button className="btn btn-secondary" onClick={() => scrollTo('plan')}>See a sample plan</button>
            </div>
            <div className="hero-trust">
              <div className="trust-avatars" aria-hidden="true">
                <span className="avatar" style={{background:'#E8F1EC', color:'#2F6B4F'}}>🥕</span>
                <span className="avatar" style={{background:'#FBEDE4', color:'#E8834A'}}>🍋</span>
                <span className="avatar" style={{background:'#FBF5E3', color:'#C89B2C'}}>🥑</span>
                <span className="avatar" style={{background:'#F0EAE1', color:'#7A6A55'}}>🍳</span>
              </div>
              <p className="trust-text">Built for real kitchens <span className="trust-dot" aria-hidden="true"></span> no account needed</p>
            </div>
          </div>

          <div className="hero-visual">
            <div className="hero-card card">
              <div className="hero-card-header">
                <div>
                  <p className="hero-card-label">Tonight's best pick</p>
                  <h3 className="hero-card-title">{tonight.name}</h3>
                </div>
                <span className="hero-card-emoji" aria-hidden="true">{tonight.emoji}</span>
              </div>
              <div className="hero-card-meta">
                <span className="meta-chip"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>{tonight.time} min</span>
                <span className="meta-chip"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/></svg>{tonight.servings} servings</span>
                <span className="meta-chip meta-chip-good">${tonight.costPerServing.toFixed(2)}/serving</span>
              </div>
              <div className="hero-card-ingredients">
                <p className="hero-card-sub">Uses from your pantry</p>
                <div className="ingredient-pills">
                  {tonight.ingredients.slice(0, 5).map((ing) => {
                    const has = pantryItems.some(p => ing.name.toLowerCase().includes(p.toLowerCase()) || p.toLowerCase().includes(ing.name.toLowerCase()));
                    return (
                      <span key={ing.name} className={`ing-pill ${has ? 'ing-pill-have' : ''}`}>
                        {has && <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>}
                        {ing.name}
                      </span>
                    );
                  })}
                </div>
              </div>
              <div className="hero-card-footer">
                <div className="pantry-match">
                  <div className="pantry-match-top">
                    <span>Pantry match</span>
                    <span className="pantry-match-pct">{stats.pantryCoverage}%</span>
                  </div>
                  <div className="pantry-match-bar"><span className="pantry-match-fill" style={{width: pantryCoverageWidth}}></span></div>
                </div>
                <button className="btn btn-primary btn-sm" onClick={() => scrollTo('planner')}>Build my plan</button>
              </div>
            </div>
            <div className="floating-note floating-note-a">
              <span className="floating-note-icon">🌿</span>
              <div><p className="floating-note-title">Less waste</p><p className="floating-note-text">Use what's already open</p></div>
            </div>
            <div className="floating-note floating-note-b">
              <span className="floating-note-icon">🛒</span>
              <div><p className="floating-note-title">One list</p><p className="floating-note-text">Everything in one trip</p></div>
            </div>
          </div>
        </div>
      </section>
      {/* Planner / Pantry input */}
      <section className="section planner-section" id="planner">
        <div className="container">
          <div className="section-header reveal">
            <p className="section-label">The planner</p>
            <h2 className="section-title">What's in your kitchen?</h2>
            <p className="section-desc">Add a few ingredients you already have. PantryPilot will plan around them and only shop for what's missing.</p>
          </div>

          <div className="planner-grid">
            <div className="card pantry-card reveal reveal-delay-1">
              <div className="card-block">
                <div className="card-block-header">
                  <div>
                    <h3 className="card-title">Your pantry</h3>
                    <p className="card-sub">Type an ingredient and press Enter.</p>
                  </div>
                  <button className="btn-ghost" onClick={addStaples}>+ Add staples</button>
                </div>
                <div className="pantry-input-row">
                  <input
                    className="input"
                    type="text"
                    placeholder="e.g. chicken, tomatoes, rice..."
                    value={pantryInput}
                    onChange={(e) => setPantryInput(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addPantryItem(pantryInput); } }}
                    aria-label="Add a pantry item"
                  />
                  <button className="btn btn-primary" onClick={() => addPantryItem(pantryInput)}>Add</button>
                </div>
                <div className="pantry-pills" aria-live="polite">
                  {pantryItems.length === 0 && <p className="empty-hint">No items yet. Add a few things you have on hand.</p>}
                  {pantryItems.map((item) => (
                    <span className="pill" key={item}>
                      {item}
                      <button aria-label={`Remove ${item}`} onClick={() => removePantryItem(item)}>×</button>
                    </span>
                  ))}
                </div>
              </div>

              <div className="card-divider"></div>

              <div className="card-block magic-block">
                <div className="card-block-header">
                  <div>
                    <h3 className="card-title"><span className="magic-spark" aria-hidden="true">✨</span> Magic add</h3>
                    <p className="card-sub">Paste a fridge note, leftovers, or a messy list — we'll pull out the ingredients.</p>
                  </div>
                </div>
                <textarea
                  className="input magic-textarea"
                  rows={3}
                  placeholder={"e.g.\n2 eggs\nhalf an onion\nleftover chicken\nsome spinach and a lemon"}
                  value={magicText}
                  onChange={(e) => setMagicText(e.target.value)}
                  aria-label="Paste ingredients to parse"
                />
                <div className="magic-actions">
                  <button className="btn btn-secondary btn-sm" onClick={handleMagicAdd}>Parse & add items</button>
                  <span className="magic-hint">Detects ingredients, ignores quantities &amp; noise.</span>
                </div>
              </div>

              <div className="card-divider"></div>

              <div className="card-block">
                <h3 className="card-title">Preferences</h3>
                <p className="card-sub">Fine-tune the plan to fit your life.</p>
                <div className="prefs-grid">
                  <label className="field">
                    <span className="field-label">Diet</span>
                    <select className="input" value={prefs.diet} onChange={(e) => setPrefs(p => ({ ...p, diet: e.target.value }))}>
                      <option value="none">No preference</option>
                      <option value="vegetarian">Vegetarian</option>
                      <option value="vegan">Vegan</option>
                      <option value="gluten-free">Gluten-free</option>
                    </select>
                  </label>
                  <label className="field">
                    <span className="field-label">Budget</span>
                    <select className="input" value={prefs.budget} onChange={(e) => setPrefs(p => ({ ...p, budget: e.target.value }))}>
                      <option value="low">Low (budget-friendly)</option>
                      <option value="medium">Medium</option>
                      <option value="high">Flexible</option>
                    </select>
                  </label>
                  <label className="field">
                    <span className="field-label">Max cook time</span>
                    <select className="input" value={prefs.maxTime} onChange={(e) => setPrefs(p => ({ ...p, maxTime: Number(e.target.value) }))}>
                      <option value={15}>15 minutes</option>
                      <option value={25}>25 minutes</option>
                      <option value={35}>35 minutes</option>
                      <option value={60}>No rush (60+)</option>
                    </select>
                  </label>
                </div>
              </div>

              <div className="card-actions">
                <button className="btn btn-primary" onClick={handleGenerate}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"/></svg>
                  Generate my plan
                </button>
                <p className="card-actions-note">Free, private, and saved in your browser.</p>
              </div>
            </div>

            <div className="planner-side reveal reveal-delay-2">
              <div className="card stats-card">
                <p className="card-kicker">This week's snapshot</p>
                <div className="stats-grid">
                  <div className="stat">
                    <p className="stat-value">{stats.pantryCoverage}<span className="stat-unit">%</span></p>
                    <p className="stat-label">Pantry match</p>
                  </div>
                  <div className="stat">
                    <p className="stat-value">${stats.totalCost}</p>
                    <p className="stat-label">Est. week cost</p>
                  </div>
                  <div className="stat">
                    <p className="stat-value">{stats.totalMeals}</p>
                    <p className="stat-label">Meals planned</p>
                  </div>
                  <div className="stat">
                    <p className="stat-value">${stats.wasteSaved}</p>
                    <p className="stat-label">Waste saved</p>
                  </div>
                </div>
                <div className="stats-foot">
                  <div className="stats-foot-row">
                    <span>Average per meal</span>
                    <strong>${stats.avgCostPerMeal}</strong>
                  </div>
                  <div className="stats-foot-row">
                    <span>Total cook time</span>
                    <strong>{Math.round(stats.totalTime / 60)}h {stats.totalTime % 60}m</strong>
                  </div>
                </div>
              </div>

              <div className="card tonight-card">
                <div className="tonight-top">
                  <p className="card-kicker">Cook tonight</p>
                  <span className="tonight-emoji" aria-hidden="true">{tonight.emoji}</span>
                </div>
                <h3 className="tonight-name">{tonight.name}</h3>
                <p className="tonight-desc">Best match for your pantry right now. Ready in {tonight.time} minutes.</p>
                <div className="tonight-meta">
                  <span className="meta-chip">{tonight.time} min</span>
                  <span className="meta-chip">{tonight.calories} cal</span>
                  <span className="meta-chip meta-chip-good">${tonight.costPerServing.toFixed(2)}/serving</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
      {/* Weekly Plan */}
      <section className="section plan-section" id="plan">
        <div className="container">
          <div className="section-header section-header-row reveal">
            <div>
              <p className="section-label">Your week</p>
              <h2 className="section-title">A plan that actually fits.</h2>
              <p className="section-desc">Seven days of meals built around your pantry. Tap a meal for the recipe, or swap it.</p>
            </div>
            <button className="btn btn-secondary" onClick={handleGenerate}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>
              Regenerate
            </button>
          </div>

          <div className="day-tabs reveal" role="tablist" aria-label="Days of the week">
            {DAY_NAMES.map((day, i) => (
              <button
                key={day}
                role="tab"
                aria-selected={activeDay === i}
                className={`day-tab ${activeDay === i ? 'active' : ''}`}
                onClick={() => setActiveDay(i)}
              >
                <span className="day-tab-short">{day.slice(0, 3)}</span>
                <span className="day-tab-full">{day}</span>
              </button>
            ))}
          </div>

          <div className="plan-grid reveal reveal-delay-1">
            {DAY_NAMES.map((day, dayIndex) => (
              <div className={`day-column ${activeDay === dayIndex ? 'active-day' : ''}`} key={day}>
                <div className="day-column-header">
                  <span className="day-name">{day}</span>
                  <span className="day-date-label">Day {dayIndex + 1}</span>
                </div>
                <div className="day-meals">
                  {['breakfast', 'lunch', 'dinner'].map((mealKey) => {
                    const recipe = getRecipeById(plan[dayIndex]?.meals[mealKey]);
                    if (!recipe) return null;
                    const isCooked = !!cooked[`${dayIndex}-${mealKey}`];
                    return (
                      <div className={`meal-card ${isCooked ? 'is-cooked' : ''}`} key={mealKey} onClick={() => openMeal(dayIndex, mealKey)} role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openMeal(dayIndex, mealKey); } }}>
                        <div className="meal-card-top">
                          <span className="meal-type">
                            <span className="meal-type-icon" aria-hidden="true">{MEAL_ICONS[mealKey]}</span>
                            {MEAL_LABELS[mealKey]}
                          </span>
                          <div className="meal-card-actions">
                            {isCooked && <span className="cooked-badge" aria-label="Cooked">✓</span>}
                            <button className="swap-btn" onClick={(e) => { e.stopPropagation(); swapMeal(dayIndex, mealKey); }} aria-label={`Swap ${mealKey} for ${day}`} title="Swap this meal">
                              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polyline points="16 3 21 3 21 8"/><line x1="4" y1="20" x2="21" y2="3"/><polyline points="21 16 21 21 16 21"/><line x1="15" y1="15" x2="21" y2="21"/><line x1="4" y1="4" x2="9" y2="9"/></svg>
                            </button>
                          </div>
                        </div>
                        <p className="meal-name"><span className="meal-emoji" aria-hidden="true">{recipe.emoji}</span>{recipe.name}</p>
                        <div className="meal-meta">
                          <span>{recipe.time} min</span>
                          <span className="meta-dot" aria-hidden="true"></span>
                          <span>${recipe.costPerServing.toFixed(2)}/srv</span>
                          {isCooked && <span className="cooked-text">Cooked</span>}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
          <p className="plan-hint reveal">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{verticalAlign:'-2px', marginRight:6}}><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>
            Tip: tap a meal to see the recipe &amp; mark it cooked. Use the swap icon to replace it.
          </p>
        </div>
      </section>
      {/* Grocery List */}
      <section className="section grocery-section" id="grocery">
        <div className="container">
          <div className="section-header section-header-row reveal">
            <div>
              <p className="section-label">Grocery list</p>
              <h2 className="section-title">One list. One trip.</h2>
              <p className="section-desc">Everything you need for the week, minus what you already have. Check items off as you shop.</p>
            </div>
            <div className="grocery-actions">
              <button className="btn btn-secondary btn-sm" onClick={clearChecked}>Clear checks</button>
              <button className="btn btn-primary btn-sm" onClick={copyGroceryList}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
                Copy list
              </button>
            </div>
          </div>

          <div className="grocery-layout">
            <div className="card grocery-card reveal reveal-delay-1">
              <div className="grocery-card-header">
                <div>
                  <h3 className="card-title">Shopping list</h3>
                  <p className="card-sub">{totalGroceryItems} items &middot; {checkedCount} checked off</p>
                </div>
                <div className="grocery-progress">
                  <div className="grocery-progress-bar">
                    <span className="grocery-progress-fill" style={{width: totalGroceryItems ? `${(checkedCount / totalGroceryItems) * 100}%` : '0%'}}></span>
                  </div>
                </div>
              </div>
              <div className="grocery-groups">
                {groceryGroups.length === 0 && (
                  <p className="empty-grocery">Your pantry covers everything for this plan. Nice! 🎉</p>
                )}
                {groceryGroups.map((group) => (
                  <div className="grocery-group" key={group.category}>
                    <h4 className="grocery-group-title">{group.category}</h4>
                    <ul className="grocery-items">
                      {group.items.map((item) => {
                        const key = `${group.category}:${item.name}`;
                        const isChecked = !!checked[key];
                        return (
                          <li key={key} className={`grocery-item ${isChecked ? 'checked' : ''}`}>
                            <label className="grocery-check">
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => toggleChecked(key)}
                              />
                              <span className="grocery-check-ui" aria-hidden="true">
                                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
                              </span>
                              <span className="grocery-item-name">{capitalize(item.name)}</span>
                            </label>
                            <span className="grocery-item-amount">{formatAmount(item)}</span>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </div>
            </div>

            <div className="grocery-side reveal reveal-delay-2">
              <div className="card pantry-summary-card">
                <p className="card-kicker">Already in your pantry</p>
                <h3 className="card-title">You're covered on these</h3>
                <p className="card-sub">These pantry items are being used in this week's plan, so we left them off the list.</p>
                <div className="pantry-pills pantry-pills-muted">
                  {pantryItems.filter(p => {
                    const allIng = plan.flatMap(d => ['breakfast','lunch','dinner'].flatMap(m => getRecipeById(d.meals[m])?.ingredients || []));
                    return allIng.some(ing => ing.name.toLowerCase().includes(p.toLowerCase()) || p.toLowerCase().includes(ing.name.toLowerCase()));
                  }).map(p => (
                    <span className="pill pill-muted" key={p}>
                      <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true" style={{marginRight:2}}><polyline points="20 6 9 17 4 12"/></svg>
                      {p}
                    </span>
                  ))}
                  {pantryItems.length === 0 && <p className="empty-hint">Add pantry items to see matches here.</p>}
                </div>
              </div>

              {swapSuggestions.length > 0 && (
                <div className="card swap-suggest-card">
                  <p className="card-kicker">Smart swaps</p>
                  <h3 className="card-title">Use what you have</h3>
                  <ul className="swap-list">
                    {swapSuggestions.map((s, i) => (
                      <li key={i} className="swap-item">
                        <span className="swap-missing">{capitalize(s.missing)}</span>
                        <span className="swap-arrow" aria-hidden="true">→</span>
                        <span className="swap-use">use {s.useInstead}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="card tip-card">
                <div className="tip-icon" aria-hidden="true">💡</div>
                <div>
                  <h4 className="tip-title">Small tip, big difference</h4>
                  <p className="tip-text">Planning around what you already have is the easiest way to cut food waste. PantryPilot prioritizes recipes that use your pantry first.</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Impact Dashboard */}
      <section className="section impact-section" id="impact">
        <div className="container">
          <div className="section-header reveal">
            <p className="section-label">Your impact</p>
            <h2 className="section-title">Good for your kitchen. Good for your wallet.</h2>
            <p className="section-desc">See how planning around your pantry adds up — less waste, smarter spending, and a streak worth keeping.</p>
          </div>

          <div className="impact-grid reveal reveal-delay-1">
            <div className="card impact-card impact-card-main">
              <div className="impact-main-top">
                <div>
                  <p className="card-kicker">This week's impact</p>
                  <h3 className="impact-big-number">${moneySavedWeek}<span className="impact-big-unit"> saved</span></h3>
                  <p className="impact-big-sub">estimated by planning around what you already have (vs. buying everything new).</p>
                </div>
                <div className="impact-ring" aria-hidden="true">
                  <svg viewBox="0 0 120 120" width="120" height="120">
                    <circle cx="60" cy="60" r="52" fill="none" stroke="#EAF1EC" strokeWidth="12" />
                    <circle cx="60" cy="60" r="52" fill="none" stroke="#3E7D5D" strokeWidth="12" strokeLinecap="round"
                      strokeDasharray={`${2 * Math.PI * 52}`}
                      strokeDashoffset={`${2 * Math.PI * 52 * (1 - stats.pantryCoverage / 100)}`}
                      transform="rotate(-90 60 60)" />
                    <text x="60" y="56" textAnchor="middle" fontSize="22" fontWeight="700" fill="#1F2A1F" fontFamily="Fraunces, Georgia, serif">{stats.pantryCoverage}%</text>
                    <text x="60" y="74" textAnchor="middle" fontSize="10" fill="#6A7A6A" fontFamily="DM Sans, sans-serif">pantry used</text>
                  </svg>
                </div>
              </div>
              <div className="impact-stats-row">
                <div className="impact-mini">
                  <p className="impact-mini-value">${stats.wasteSaved}</p>
                  <p className="impact-mini-label">Food waste avoided</p>
                </div>
                <div className="impact-mini">
                  <p className="impact-mini-value">{cookedCount}</p>
                  <p className="impact-mini-label">Meals cooked</p>
                </div>
                <div className="impact-mini">
                  <p className="impact-mini-value">{impactHistory.plansGenerated || 1}</p>
                  <p className="impact-mini-label">Plans generated</p>
                </div>
                <div className="impact-mini">
                  <p className="impact-mini-value">{streak}<span className="impact-mini-unit"> day{streak === 1 ? '' : 's'}</span></p>
                  <p className="impact-mini-label">Cooking streak</p>
                </div>
              </div>
            </div>

            <div className="card impact-card">
              <p className="card-kicker">Pantry usage by day</p>
              <h3 className="card-title">Your week at a glance</h3>
              <div className="impact-bars">
                {plan.map((day, i) => {
                  const meals = ['breakfast','lunch','dinner'].map(m => getRecipeById(day.meals[m])).filter(Boolean);
                  const total = meals.reduce((n, r) => n + r.ingredients.length, 0);
                  const have = meals.reduce((n, r) => n + r.ingredients.filter(ing => pantryItems.some(p => ing.name.toLowerCase().includes(p.toLowerCase()) || p.toLowerCase().includes(ing.name.toLowerCase()))).length, 0);
                  const pct = total ? Math.round((have/total)*100) : 0;
                  return (
                    <div className="impact-bar-row" key={i}>
                      <span className="impact-bar-label">{DAY_NAMES[i].slice(0,3)}</span>
                      <div className="impact-bar-track"><span className="impact-bar-fill" style={{width: `${pct}%`}}></span></div>
                      <span className="impact-bar-pct">{pct}%</span>
                    </div>
                  );
                })}
              </div>
              <p className="impact-bars-note">Higher bars mean more of that day's meals come from your pantry.</p>
            </div>
          </div>
        </div>
      </section>
      {/* Recipe Drawer */}
      {selectedMeal && selectedRecipe && (
        <div className="drawer-overlay" onClick={(e) => { if (e.target === e.currentTarget) closeDrawer(); }} role="dialog" aria-modal="true" aria-label={selectedRecipe.name}>
          <div className="drawer card">
            <div className="drawer-header">
              <div className="drawer-header-left">
                <p className="drawer-kicker">{DAY_NAMES[selectedMeal.dayIndex]} · {MEAL_LABELS[selectedMeal.mealKey]}</p>
                <h3 className="drawer-title"><span className="drawer-emoji" aria-hidden="true">{selectedRecipe.emoji}</span>{selectedRecipe.name}</h3>
                <div className="drawer-meta">
                  <span className="meta-chip">{selectedRecipe.time} min</span>
                  <span className="meta-chip">{selectedRecipe.calories} cal</span>
                  <span className="meta-chip meta-chip-good">${selectedRecipe.costPerServing.toFixed(2)}/serving</span>
                </div>
              </div>
              <button className="btn-icon drawer-close" onClick={closeDrawer} aria-label="Close recipe details">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
              </button>
            </div>

            <div className="drawer-body">
              <div className="drawer-section">
                <div className="drawer-section-header">
                  <h4 className="drawer-section-title">Ingredients</h4>
                  <div className="servings-control">
                    <span className="servings-label">Servings</span>
                    <button className="servings-btn" onClick={() => setServingsMult(m => Math.max(0.5, +(m - 0.5).toFixed(1)))} aria-label="Decrease servings">−</button>
                    <span className="servings-value">{scaleAmount(selectedRecipe.servings, servingsMult)}</span>
                    <button className="servings-btn" onClick={() => setServingsMult(m => Math.min(5, +(m + 0.5).toFixed(1)))} aria-label="Increase servings">+</button>
                  </div>
                </div>
                <ul className="drawer-ingredients">
                  {selectedRecipe.ingredients.map((ing) => {
                    const has = pantryItems.some(p => ing.name.toLowerCase().includes(p.toLowerCase()) || p.toLowerCase().includes(ing.name.toLowerCase()));
                    return (
                      <li key={ing.name} className={`drawer-ing ${has ? 'have' : 'need'}`}>
                        <span className="drawer-ing-mark" aria-hidden="true">{has ? '✓' : '•'}</span>
                        <span className="drawer-ing-name">{capitalize(ing.name)}</span>
                        <span className="drawer-ing-amount">{scaleAmount(ing.amount, servingsMult)} {ing.unit}</span>
                      </li>
                    );
                  })}
                </ul>
                <p className="drawer-ing-legend"><span className="legend-have">✓ in pantry</span> <span className="legend-need">• to buy</span></p>
              </div>

              <div className="drawer-section">
                <h4 className="drawer-section-title">Steps</h4>
                <ol className="drawer-steps">
                  {selectedRecipe.steps.map((step, i) => (
                    <li key={i} className="drawer-step">
                      <span className="drawer-step-num">{i + 1}</span>
                      <span className="drawer-step-text">{step}</span>
                    </li>
                  ))}
                </ol>
              </div>
            </div>

            <div className="drawer-footer">
              <button className={`btn ${selectedCooked ? 'btn-secondary' : 'btn-primary'}`} onClick={() => toggleCooked(selectedMeal.dayIndex, selectedMeal.mealKey)}>
                {selectedCooked ? 'Cooked ✓ (undo)' : 'Mark as cooked'}
              </button>
              <button className="btn btn-secondary" onClick={() => { swapMeal(selectedMeal.dayIndex, selectedMeal.mealKey); showNotice('Meal swapped!'); }}>Swap this meal</button>
            </div>
          </div>
        </div>
      )}

      {/* Footer */}
      <footer className="site-footer">
        <div className="container footer-inner">
          <div className="footer-brand">
            <div className="footer-brand-mark">
              <span className="brand-mark" aria-hidden="true">
                <svg viewBox="0 0 32 32" width="28" height="28" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path d="M7 21.5C7 16.5 9.5 13 13 10.5C14.5 9.4 15.5 7.8 16 6C16.5 7.8 17.5 9.4 19 10.5C22.5 13 25 16.5 25 21.5C25 24.5 22.5 27 19 27H13C9.5 27 7 24.5 7 21.5Z" fill="#A9C7B7" fillOpacity="0.3" stroke="#A9C7B7" strokeWidth="1.5"/>
                  <path d="M16 14V23M13 20L16 23L19 20" stroke="#A9C7B7" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
              </span>
              <span className="brand-name">PantryPilot</span>
            </div>
            <p className="footer-tagline">Plan meals around what you have. Waste less. Eat better.</p>
          </div>
          <div className="footer-cols">
            <div className="footer-col">
              <p className="footer-heading">Product</p>
              <button className="footer-link" onClick={() => scrollTo('planner')}>Planner</button>
              <button className="footer-link" onClick={() => scrollTo('plan')}>Weekly plan</button>
              <button className="footer-link" onClick={() => scrollTo('grocery')}>Grocery list</button>
              <button className="footer-link" onClick={() => scrollTo('impact')}>Impact</button>
            </div>
            <div className="footer-col">
              <p className="footer-heading">Project</p>
              <span className="footer-link footer-link-static">Built for the "Amplify Your Ideas" hackathon</span>
              <span className="footer-link footer-link-static">Category: Daily Life Enhancement</span>
              <span className="footer-link footer-link-static">Deployed on AWS Amplify</span>
              <a className="footer-link" href="https://github.com/shubhamos-ai/pantry-pilot" target="_blank" rel="noreferrer">GitHub repo</a>
            </div>
          </div>
        </div>
        <div className="container footer-bottom">
          <p className="footer-copy">© {new Date().getFullYear()} PantryPilot. Made with care for real kitchens.</p>
          <p className="footer-note">Your data stays in your browser.</p>
        </div>
      </footer>

      <div className={`notice ${notice ? 'show' : ''}`} role="status" aria-live="polite">{notice}</div>
    </div>
  );
}
