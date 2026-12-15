import { useEffect, useMemo, useState } from 'react';
import './App.css';
import { RECIPES, PANTRY_STAPLES } from './data/recipes.js';
import { generatePlan, buildGroceryList, computeStats, getRecipeById, pickTonight } from './utils/planner.js';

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

function capitalize(s) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export default function App() {
  const saved = loadState();
  const [pantryInput, setPantryInput] = useState('');
  const [pantryItems, setPantryItems] = useState(saved?.pantryItems || DEFAULT_PANTRY);
  const [prefs, setPrefs] = useState(saved?.prefs || DEFAULT_PREFS);
  const [plan, setPlan] = useState(() => saved?.plan || generatePlan(DEFAULT_PANTRY, DEFAULT_PREFS));
  const [checked, setChecked] = useState(saved?.checked || {});
  const [activeDay, setActiveDay] = useState(0);
  const [notice, setNotice] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    saveState({ pantryItems, prefs, plan, checked });
  }, [pantryItems, prefs, plan, checked]);

  // reveal on scroll
  useEffect(() => {
    const els = document.querySelectorAll('.reveal');
    const obs = new IntersectionObserver((entries) => {
      entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('visible'); obs.unobserve(e.target); } });
    }, { threshold: 0.12 });
    els.forEach((el) => obs.observe(el));
    return () => obs.disconnect();
  }, []);

  const groceryGroups = useMemo(() => buildGroceryList(plan, pantryItems), [plan, pantryItems]);
  const stats = useMemo(() => computeStats(plan, pantryItems), [plan, pantryItems]);
  const tonight = useMemo(() => pickTonight(pantryItems, prefs), [pantryItems, prefs]);

  const pantryCoverageWidth = `${stats.pantryCoverage}%`;

  function showNotice(msg) {
    setNotice(msg);
    window.clearTimeout(showNotice._t);
    showNotice._t = window.setTimeout(() => setNotice(''), 2200);
  }

  function addPantryItem(raw) {
    const val = raw.trim().toLowerCase();
    if (!val) return;
    if (pantryItems.includes(val)) {
      setPantryInput('');
      showNotice(`"${val}" is already in your pantry.`);
      return;
    }
    setPantryItems((prev) => [...prev, val]);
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

  function handleGenerate() {
    const newPlan = generatePlan(pantryItems, prefs, 7);
    setPlan(newPlan);
    setChecked({});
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

  return (
    <div className="app">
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
              <p className="section-desc">Seven days of meals built around your pantry. Don't like something? Swap it.</p>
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
                    return (
                      <div className="meal-card" key={mealKey}>
                        <div className="meal-card-top">
                          <span className="meal-type">
                            <span className="meal-type-icon" aria-hidden="true">{MEAL_ICONS[mealKey]}</span>
                            {MEAL_LABELS[mealKey]}
                          </span>
                          <button className="swap-btn" onClick={() => swapMeal(dayIndex, mealKey)} aria-label={`Swap ${mealKey} for ${day}`} title="Swap this meal">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polyline points="16 3 21 3 21 8"/><line x1="4" y1="20" x2="21" y2="3"/><polyline points="21 16 21 21 16 21"/><line x1="15" y1="15" x2="21" y2="21"/><line x1="4" y1="4" x2="9" y2="9"/></svg>
                          </button>
                        </div>
                        <p className="meal-name"><span className="meal-emoji" aria-hidden="true">{recipe.emoji}</span>{recipe.name}</p>
                        <div className="meal-meta">
                          <span>{recipe.time} min</span>
                          <span className="meta-dot" aria-hidden="true"></span>
                          <span>${recipe.costPerServing.toFixed(2)}/srv</span>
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
            Tip: tap the swap icon on any meal to replace it with another {prefs.diet !== 'none' ? prefs.diet : ''} option.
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
                    // show only ones that appear in plan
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
            </div>
            <div className="footer-col">
              <p className="footer-heading">Project</p>
              <span className="footer-link footer-link-static">Built for the "Amplify Your Ideas" hackathon</span>
              <span className="footer-link footer-link-static">Category: Daily Life Enhancement</span>
            </div>
          </div>
        </div>
        <div className="container footer-bottom">
          <p className="footer-copy">© {new Date().getFullYear()} PantryPilot. Made with care for real kitchens.</p>
          <p className="footer-note">Your data stays in your browser.</p>
        </div>
      </footer>

      {/* Notice toast */}
      <div className={`notice ${notice ? 'show' : ''}`} role="status" aria-live="polite">{notice}</div>
    </div>
  );
}
