# Real Model API Integration

SignalGEO never asks end users to paste provider keys into the browser. Credentials are injected into the application and worker as server-side environment variables.

## 1. Choose providers

| Provider | Environment variables | Retrieval mode | Default model |
|---|---|---|---|
| OpenAI / ChatGPT | `OPENAI_API_KEY`, `OPENAI_MODEL` | Native OpenAI web search | `gpt-5.6-luna` |
| Anthropic / Claude | `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL` | Native Anthropic web search | `claude-sonnet-4-6` |
| Perplexity | `PERPLEXITY_API_KEY`, `PERPLEXITY_MODEL` | Native Sonar search and citations | `sonar-pro` |
| Google Gemini | `GEMINI_API_KEY`, `GEMINI_MODEL` | Google Search grounding | `gemini-3.5-flash` |
| DeepSeek | `DEEPSEEK_API_KEY`, `DEEPSEEK_BASE_URL`, `DEEPSEEK_MODEL` | Shared retrieval | `deepseek-v4-flash` |
| Alibaba Qwen | `QWEN_API_KEY`, `QWEN_BASE_URL`, `QWEN_MODEL` | Shared retrieval | `qwen3.7-plus` |
| ByteDance Doubao | `DOUBAO_API_KEY`, `DOUBAO_BASE_URL`, `DOUBAO_MODEL` | Shared retrieval | Deployment-specific endpoint ID |
| Zhipu GLM | `GLM_API_KEY`, `GLM_BASE_URL`, `GLM_MODEL` | Shared retrieval | `glm-4.5` |
| Moonshot Kimi | `KIMI_API_KEY`, `KIMI_BASE_URL`, `KIMI_MODEL` | Shared retrieval | `kimi-k2.5` |

Model availability changes independently by account and region. Treat every model value in `.env.example` as an overridable deployment default and confirm it in the provider console.

## 2. Configure native-search providers

Example OpenAI-only setup:

```dotenv
OPENAI_API_KEY=...
OPENAI_MODEL=gpt-5.6-luna
```

SignalGEO uses the OpenAI Responses API with the `web_search` tool and extracts `url_citation` annotations from the returned output text. Citations are retained with the raw observation and displayed separately from brand mentions.

Example multi-provider setup:

```dotenv
OPENAI_API_KEY=...
ANTHROPIC_API_KEY=...
PERPLEXITY_API_KEY=...
GEMINI_API_KEY=...
```

Restart both the application and worker after credential changes:

```bash
docker compose up -d --force-recreate app worker
```

## 3. Configure shared retrieval for China-based providers

DeepSeek, Qwen, Doubao, GLM, and Kimi are called through OpenAI-compatible chat-completion endpoints. SignalGEO first creates one shared web-search snapshot per prompt, then injects the same evidence into each selected compatible provider. This makes comparison materially fairer than mixing native web answers with model-memory-only answers.

The default shared search implementation uses the Perplexity Search API:

```dotenv
SHARED_SEARCH_API_URL=https://api.perplexity.ai/search
SHARED_SEARCH_API_KEY=...
SHARED_SEARCH_MAX_RESULTS=8
SHARED_SEARCH_CONTEXT_SIZE=high
REQUIRE_SHARED_RETRIEVAL=true
```

If `SHARED_SEARCH_API_KEY` is empty, SignalGEO falls back to `PERPLEXITY_API_KEY`. With `REQUIRE_SHARED_RETRIEVAL=true`, compatible-provider jobs fail rather than silently using model memory when no evidence snapshot is available.

For Qwen, the base URL varies by Alibaba Cloud region and workspace. Replace `QWEN_BASE_URL` with the exact OpenAI-compatible base URL shown in Model Studio; do not assume keys are portable between regions.

For Doubao, `DOUBAO_MODEL` is usually the inference endpoint ID created in Ark. It is intentionally blank in `.env.example` because it is deployment-specific.

## 4. Verify configuration and provider access

In the UI, open **Project Settings** and select **Check configuration**. This verifies that required server variables are present. Each configured card also provides **Test API**, which performs one bounded, potentially billable inference to validate the key, model, region, retrieval entitlement, structured output, and quota.

From automation:

```bash
curl -H "Authorization: Bearer $APP_ACCESS_TOKEN" \
  http://localhost:8080/api/analyze
```

The response includes `configured` and `retrievalReady` for every provider. A configured compatible provider is not production-ready unless shared retrieval is also ready.

Next, run a small live scan with two providers, one demand theme, and one repetition in staging. Provider APIs do not expose one universal zero-cost health endpoint, so a real bounded inference remains the reliable end-to-end check.

## 5. Start a live run through the API

```bash
curl -X POST http://localhost:8080/api/runs \
  -H "Authorization: Bearer $APP_ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "brand": "Acme",
    "website": "acme.com",
    "category": "Enterprise workflow software",
    "market": "United States",
    "audience": "IT and operations leaders at large enterprises",
    "keywords": [
      "best enterprise workflow platforms",
      "secure workflow automation software",
      "workflow tools for regulated companies",
      "enterprise workflow platform alternatives",
      "reliable low-code automation vendors"
    ],
    "models": ["openai", "anthropic", "perplexity", "gemini"],
    "mode": "live"
  }'
```

With PostgreSQL and Redis enabled, the endpoint returns HTTP 202:

```json
{"id":"run_...","status":"queued","progress":0,"mode":"live"}
```

Poll the run:

```bash
curl -H "Authorization: Bearer $APP_ACCESS_TOKEN" \
  http://localhost:8080/api/runs/run_...
```

## 6. Cost and rate controls

```dotenv
LIVE_PROMPT_LIMIT=6
LIVE_REPETITIONS=3
PROVIDER_CONCURRENCY=4
PROVIDER_TIMEOUT_MS=45000
PROVIDER_MAX_RESPONSE_BYTES=4000000
PROBE_ATTEMPTS=2
WORKER_CONCURRENCY=2
RUN_JOB_ATTEMPTS=2
```

The approximate call count is:

```text
prompt count × selected provider count × repetitions
```

Start with two providers, five prompts, and two repetitions. Increase only after measuring cost, latency, failure rate, and run-to-run variance.

Successful probes are checkpointed in PostgreSQL. If a queue job is retried, SignalGEO reloads those checkpoints and calls only missing probes. Optional `*_INPUT_USD_PER_MILLION`, `*_OUTPUT_USD_PER_MILLION`, and `*_SEARCH_USD_PER_CALL` variables populate cost telemetry using the organization’s current contracted rates.

## 7. Projects and recurring scans

Creating a run with PostgreSQL enabled also upserts the monitoring project. The **Runs & Schedules** screen can open historical reports and create daily, weekly, or monthly live schedules. Equivalent endpoints are documented in `openapi.yaml`.

## 8. Credential handling

- Never expose provider keys through `NEXT_PUBLIC_*` variables.
- Store secrets in AWS Secrets Manager, Azure Key Vault, Google Secret Manager, Vault, or the organization’s equivalent.
- Inject credentials into both `app` and `worker` containers.
- Rotate provider keys on the provider’s recommended cadence.
- Restart app and worker after rotation, then run provider readiness checks.
- Use separate provider projects and budgets for development, staging, and production.

## Official references

- [OpenAI web search](https://developers.openai.com/api/docs/guides/tools-web-search)
- [Anthropic web search](https://platform.claude.com/docs/en/agents-and-tools/tool-use/web-search-tool)
- [Perplexity Search API](https://docs.perplexity.ai/docs/search/quickstart)
- [Gemini Google Search grounding](https://ai.google.dev/gemini-api/docs/google-search)
- [DeepSeek API](https://api-docs.deepseek.com/)
- [Alibaba Cloud Model Studio models](https://www.alibabacloud.com/help/en/model-studio/models)
- [Alibaba Cloud OpenAI-compatible Qwen API](https://www.alibabacloud.com/help/en/model-studio/qwen-api-reference)
- [Volcano Engine Ark Chat Completions](https://api.volcengine.com/api-docs/view?action=ListSeatInfoUsages&serviceCode=ark&version=2024-01-01)
