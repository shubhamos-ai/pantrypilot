# Agent Toolkit / Amplify Proof

This project was built for the AWS Builder Center hackathon **Amplify Your Ideas** using an agentic development workflow and deployed on **AWS Amplify**.

## Amplify deployment (proof)
- **Live Amplify URL:** https://pantrypilot.amplify.app
- **Amplify Console app:** `pantrypilot` (GitHub-connected, branch `main`)
- **Build config:** `amplify.yml` (Vite static build, output `dist/`)

## Build settings (Amplify)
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

## Agentic build workflow
- Planned and implemented the app in an agentic coding environment.
- Used browser automation to review hackathon requirements and configure the Builder Center submission draft.
- Deployed the GitHub-connected repo to AWS Amplify Hosting and verified the live URL.

## Repo / Live
- Repo: https://github.com/shubhamos-ai/pantry-pilot
- Live: https://pantrypilot.amplify.app
