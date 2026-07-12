# SignalGEO Enterprise

SignalGEO is a self-hosted AI search visibility operating system for brand, growth, communications, and GEO teams. It measures how brands appear across US and China-based AI models, tracks citations, audits website readiness, benchmarks competitors, and converts evidence gaps into prioritized actions.

Current release: **0.4.0**.

## What an enterprise receives

- English-only web application, source code, API responses, sample data, and documentation
- Website GEO audit with no model API cost
- Blinded prompt testing that excludes the target brand from model inputs
- Native-search support for OpenAI, Anthropic, Perplexity, and Gemini
- Shared-retrieval support for DeepSeek, Qwen, Doubao, Zhipu GLM, and Kimi
- Exact alias/domain entity resolution and brand-attributed citations
- Position-weighted visibility, mention rate, share of voice, average rank, official citation rate, positive recommendation rate, and cluster-bootstrap confidence intervals
- PostgreSQL persistence for runs, raw observations, citations, audits, and audit logs
- Durable projects, run history, recurring schedules, action status, and probe-level checkpoints
- Redis-backed asynchronous jobs with bounded probe retries, progress, and a separate worker
- Token or trusted-header SSO protection, workspace context, Origin checks, and rate limits
- Docker Compose deployment with PostgreSQL, Redis, application, worker, and Caddy gateway
- Health checks, database migrations, cost boundaries, JSON export, and browser-local report recovery

## Fastest enterprise deployment

```bash
cp .env.example .env
```

Set at least the following values in `.env`:

```dotenv
POSTGRES_PASSWORD=<long-random-password>
APP_ACCESS_TOKEN=<long-random-access-token>
SESSION_SECRET=<long-random-session-secret>
OPENAI_API_KEY=<provider-key>
```

Generate secure values with:

```bash
openssl rand -hex 32
```

Start the complete stack:

```bash
docker compose up -d --build
```

Open [http://localhost:8080](http://localhost:8080), enter `APP_ACCESS_TOKEN`, and run the provider configuration check under **Project Settings**. Then run a two-provider live scan to validate provider access, model availability, quota, and retrieval.

Check runtime readiness:

```bash
curl http://localhost:8080/api/health
```

## Local development

```bash
npm install
npm run dev
```

Without a local `.env`, development runs with authentication, PostgreSQL, and Redis disabled. Demo scans and website audits still work. For a complete local runtime, start PostgreSQL and Redis, copy `.env.example`, run `npm run db:migrate`, then run the app and worker in separate terminals.

## Documentation

- [Enterprise deployment](docs/DEPLOYMENT.md)
- [Real model API integration](docs/API_INTEGRATION.md)
- [Security model](docs/SECURITY.md)
- [Operations and backup](docs/OPERATIONS.md)
- [GTM and enterprise readiness](docs/GTM_READINESS.md)
- [OpenAPI 3.1 definition](openapi.yaml)

## Measurement method

```text
Position Score = sum((K - rank + 1) / K) / valid runs * 100
Mention Rate = responses mentioning the target brand / valid responses
Share of Voice = target position-weighted mentions / all weighted mentions
Official Citation Rate = target mentions citing the official domain / target mentions

AI Visibility =
  40% Position Score
  25% Valid-provider Coverage
  20% Attributed Official Citations
  15% Positive Recommendation
```

Every report is bounded by prompt set, market, provider set, model versions, retrieval mode, run date, and repetition count. It is an estimate, not a permanent universal ranking.

## Validation

```bash
npm test
npm run lint
npm run verify:english
npm run build
npm audit --omit=dev
docker compose config
npm run test:docker
```
