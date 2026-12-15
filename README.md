# PantryPilot 🥬

**Turn what you already have into meals you'll love.**

PantryPilot is a smart weekly meal planner that builds a personalized meal plan around the ingredients already in your kitchen, then generates a grocery list for only what's missing. Less waste, less stress, better dinners.

> Built for the [Amplify Your Ideas](https://builder.aws.com/build/hackathons/f6996585-e410-3e91-911c-cffaf779e7ae) hackathon on AWS Builder Center.  
> **Category:** `#daily-life-enhancement`

---

## Why PantryPilot?

Most meal planners start with recipes and then send you shopping. PantryPilot flips that: it starts with **what's already in your pantry**.

- **Waste less:** It prioritizes recipes that use ingredients you already have.
- **Shop smarter:** Your grocery list only includes what's missing, grouped by aisle.
- **Plan fast:** Generate a full 7-day plan (breakfast, lunch, dinner) in one click.
- **Stay flexible:** Swap any meal you don't like, adjust diet/budget/time preferences, and regenerate anytime.
- **Private by default:** Everything runs in your browser. Your pantry and plan are saved locally (no account, no backend).

## Features

- **Pantry-first planning** — add what you have, get meals that match.
- **Magic add (paste & parse)** — paste a messy fridge note or leftovers list and PantryPilot extracts the ingredients automatically.
- **Smart weekly plan** — 7 days × 3 meals, tailored to your preferences.
- **Recipe details drawer** — tap any meal to see ingredients, step-by-step instructions, a servings scaler, and mark it as cooked.
- **One-click swaps** — don't like a suggestion? Swap it for another.
- **Auto grocery list** — aggregated, categorized, checkable, and copyable.
- **Smart swap suggestions** — suggests pantry-friendly substitutions for missing items (e.g. use lemon instead of lime).
- **"Cook tonight" pick** — the best match for your pantry right now.
- **Impact dashboard** — pantry match %, estimated money saved, food-waste avoided, meals cooked, cooking streak, and day-by-day pantry usage.
- **Preferences** — diet (vegetarian/vegan/gluten-free), budget, and max cook time.
- **Responsive & polished** — works beautifully on desktop and mobile.
- **Private by default** — everything runs in your browser; your plan is saved locally (`localStorage`).

## Tech stack

- **React + Vite** — fast, modern front-end
- **Vanilla CSS** — custom, warm, food-friendly design (no UI framework)
- **No backend required** — fully client-side, perfect for static hosting

## Getting started

### Prerequisites
- Node.js 18+ and npm

### Run locally

```bash
npm install
npm run dev
```

Then open the URL shown in your terminal (usually `http://localhost:5173`).

### Build for production

```bash
npm run build
npm run preview
```

The production build is output to `dist/`.

## Demo & links

- **Live app:** https://pantrypilot.amplify.app
- **GitHub:** https://github.com/shubhamos-ai/pantry-pilot
- **Demo video:** [`demo/demo-video.mp4`](demo/demo-video.mp4)
- **Agent Toolkit / Amplify proof:** [`AGENT_TOOLKIT_PROOF.md`](AGENT_TOOLKIT_PROOF.md)

## Deploy on AWS Amplify

This app is a static Vite/React build and deploys cleanly on the AWS Amplify free tier.

1. Push this repo to GitHub.
2. In the [AWS Amplify Console](https://console.aws.amazon.com/amplify/), choose **New app → Host web app**.
3. Connect your GitHub repository and branch.
4. Use these build settings (Amplify will usually auto-detect them):

```yaml
version: 1
frontend:
  phases:
    preBuild:
      commands:
        - npm ci
    build:
      commands:
        - npm run build
  artifacts:
    baseDirectory: dist
    files:
      - '**/*'
  cache:
    paths:
      - node_modules/**/*
```

5. Deploy. Amplify will give you a public `https://...amplifyapp.com` URL.

## Project structure

```
.
├── index.html
├── public/
│   └── favicon.svg
├── src/
│   ├── App.jsx            # Main app UI and state
│   ├── App.css            # Component styles
│   ├── index.css          # Global styles & design tokens
│   ├── main.jsx           # Entry point
│   ├── data/
│   │   └── recipes.js     # Curated recipe bank
│   └── utils/
│       └── planner.js     # Planning, scoring, and grocery-list logic
├── package.json
└── vite.config.js
```

## How it works

1. You add pantry items (what you already have).
2. The planner scores each recipe based on **pantry match**, your **diet**, **budget**, and **time** preferences.
3. It picks a balanced 7-day plan across breakfast, lunch, and dinner.
4. It aggregates ingredients across the plan, subtracts what your pantry covers, and builds a categorized grocery list.

## Roadmap ideas

- Drag-and-drop meal rearranging
- Custom recipe import
- Nutrition totals per day
- Shareable plan link
- Optional AI suggestions (e.g., via Amazon Bedrock) for more personalized recipes

## License

MIT — feel free to fork and build on it.
