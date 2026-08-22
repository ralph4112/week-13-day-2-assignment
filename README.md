# Week 13, Day 2: Prompt Engineering

Practice building persona-driven system prompts, four core prompt patterns (few-shot, chain-of-thought, role, constraint), and a reusable prompt testing harness with `{{variable}}` substitution.

## Setup

```bash
npm install
cp .env.example .env
```

Put your keys in `.env`:

```
ANTHROPIC_API_KEY=sk-ant-...
OPENAI_API_KEY=sk-proj-...   # only needed for the Claude vs GPT bonus
```

If a run fails with a billing / credit error, add credits at [Anthropic Console](https://console.anthropic.com/settings/billing) (and [OpenAI billing](https://platform.openai.com/settings/organization/billing/) for the bonus), then re-run. After a successful harness run, force-add the JSON so it is in the repo despite `.gitignore`:

```bash
git add -f results/prompt-results.json results/comparison-results.json
```



## Run

```bash
npm run personas    # Task 1 — 5 personas, 3 messages each, plus one revised prompt
npm run patterns    # Task 2 — few-shot, CoT, role prompting, constraints
npm run harness     # Task 3 + bonus — templates, JSON results, Claude vs GPT
```

Primary provider is Anthropic (`claude-sonnet-4-20250514`) via `client.messages.create()`.

## Project structure

```
week-13-day-2-assignment/
├── personas.js          # 5 system prompts + iteration on the home chef
├── patterns.js          # four prompt patterns with comparisons
├── test-harness.js      # {{variable}} templates, JSON output, Claude vs GPT
├── results/
│   ├── prompt-results.json
│   └── comparison-results.json
├── .env.example
└── README.md
```



## Observations



### What worked best

**Few-shot classification** was the most reliable pattern. Three labeled examples in a single user message plus `temperature: 0` and `max_tokens: 10` produced a single category name. The system line "Respond with only the category name" stopped the model from explaining itself.

**Chain-of-thought** did not always change the final number (both paths should land on **1,950 KES**), but it made the maths auditable:

1. Cost = 50kg × 80 = 4,000 KES
2. Spoilage = 10% of 50kg = 5kg → 45kg left
3. Revenue = 45 × 150 = 6,750 KES
4. Expenses = 500 + 300 = 800 KES
5. Profit = 6,750 − 4,000 − 800 = **1,950 KES**

Without CoT you only get the answer. If it is wrong, you cannot see which step failed.

**Role prompting** added East African fintech detail (MSISDN as identifier, agent float, reversal windows, ledger tables) that the generic prompt skipped. The schema was longer and more specific, not just "users, transactions, accounts."

**Constraint prompting** is brittle. "Exactly 3 bullets, each under 50 words" usually works at `temperature: 0.5`, but the model still sometimes adds a title or a fourth line. Counting words in code (`split(/\s+/)`) is the only way to know if the constraint actually held.

### Persona iteration (Kenyan Home Chef)

The first chef prompt mixed Sheng well and listed KES prices, but it often skipped **how long the food takes**. The revision added servings + cooking time to the output format and capped Sheng at 1–2 phrases per section. Re-tests then included lines like "Cooking time: 45 minutes" and were easier for a beginner to follow.

### Template harness

`substituteVariables` with `/\{\{(\w+)\}\}/g` is enough for reusable prompts. Saving `results/prompt-results.json` (prompt, reply, tokens, time) makes A/B tests possible without re-running the API.

### Bonus: Claude vs GPT

Both models get the same substituted prompt in parallel (`Promise.all`). Typical pattern:

- **GPT** is often slightly faster.
- **Claude** often writes longer copy.
- **Kenyan context** (KES, campus life, Nairobi tone) depends more on the system prompt than the provider — both do well when the prompt says "Kenyan e-commerce copywriter" / "Kenyan brands."





