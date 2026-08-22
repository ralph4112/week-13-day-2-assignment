// AI-assisted: fill {{placeholders}}, call Claude, write JSON, then (bonus) race Claude vs GPT with Promise.all.
require('dotenv').config();
const fs = require('fs');
const Anthropic = require('@anthropic-ai/sdk');
const OpenAI = require('openai');

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

const CLAUDE_MODEL = 'claude-sonnet-4-20250514';
const GPT_MODEL = 'gpt-4o';

const templates = [
  {
    name: 'product-description',
    system: 'You are a Kenyan e-commerce copywriter.',
    template:
      'Write a product description for {{productName}} in the {{category}} category, priced at KES {{price}}. Target audience: {{audience}}.',
    variables: {
      productName: 'Solar Power Bank 20000mAh',
      category: 'Electronics',
      price: '3,500',
      audience: 'university students',
    },
  },
  {
    name: 'email-generator',
    system: 'You write professional emails for Kenyan businesses.',
    template: 'Write an email from {{sender}} to {{recipient}} about {{subject}}. Tone: {{tone}}.',
    variables: {
      sender: 'James Ochieng',
      recipient: 'Client',
      subject: 'project delay',
      tone: 'apologetic but professional',
    },
  },
  {
    name: 'social-media-post',
    system: 'You create engaging social media posts for Kenyan brands.',
    template: 'Write a {{platform}} post for {{brand}} promoting {{product}}. Include relevant hashtags.',
    variables: {
      platform: 'Twitter',
      brand: 'a Nairobi coffee shop',
      product: 'new cold brew range',
    },
  },
];

// Swap every {{placeholder}} in the template for the matching value in the variables object.
function substituteVariables(template, variables) {
  return template.replace(/\{\{(\w+)\}\}/g, (_, key) => variables[key] || '');
}

function elapsedSeconds(startedAt) {
  return ((Date.now() - startedAt) / 1000).toFixed(1);
}

async function callClaude(system, prompt) {
  const startedAt = Date.now();
  const response = await anthropic.messages.create({
    model: CLAUDE_MODEL,
    max_tokens: 500,
    temperature: 0.7,
    system,
    messages: [{ role: 'user', content: prompt }],
  });
  return {
    provider: 'claude',
    text: response.content[0].text,
    inputTokens: response.usage.input_tokens,
    outputTokens: response.usage.output_tokens,
    seconds: Number(elapsedSeconds(startedAt)),
  };
}

async function callGpt(system, prompt) {
  const startedAt = Date.now();
  const completion = await openai.chat.completions.create({
    model: GPT_MODEL,
    max_tokens: 500,
    temperature: 0.7,
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: prompt },
    ],
  });
  const usage = completion.usage || {};
  return {
    provider: 'gpt',
    text: completion.choices[0].message.content,
    inputTokens: usage.prompt_tokens || 0,
    outputTokens: usage.completion_tokens || 0,
    seconds: Number(elapsedSeconds(startedAt)),
  };
}

async function runTemplates() {
  console.log(`Testing ${templates.length} prompt templates...\n`);
  const results = [];

  for (let i = 0; i < templates.length; i++) {
    const t = templates[i];
    const prompt = substituteVariables(t.template, t.variables);
    console.log(`[${i + 1}/${templates.length}] ${t.name}`);
    console.log(`  Prompt: "${prompt.slice(0, 80)}..."`);

    const reply = await callClaude(t.system, prompt);

    console.log(`  Response time: ${reply.seconds}s`);
    console.log(`  Tokens: ${reply.inputTokens} input, ${reply.outputTokens} output\n`);

    results.push({
      templateName: t.name,
      substitutedPrompt: prompt,
      system: t.system,
      response: reply.text,
      responseTimeSeconds: reply.seconds,
      tokenUsage: {
        input: reply.inputTokens,
        output: reply.outputTokens,
      },
    });
  }

  fs.mkdirSync('results', { recursive: true });
  fs.writeFileSync('results/prompt-results.json', JSON.stringify(results, null, 2));
  console.log('Results saved to results/prompt-results.json');
  return results;
}

// Bonus: hit Claude and GPT at the same time for each template, then compare.
async function compareProviders() {
  console.log('\n=== Bonus: Claude vs GPT ===\n');
  const comparisons = [];

  for (const t of templates) {
    const prompt = substituteVariables(t.template, t.variables);
    const [claude, gpt] = await Promise.all([
      callClaude(t.system, prompt),
      callGpt(t.system, prompt),
    ]);

    console.log(`=== ${t.name} ===`);
    console.log(`Claude (${claude.seconds}s, ${claude.outputTokens} tokens): "${claude.text.slice(0, 80)}..."`);
    console.log(`GPT    (${gpt.seconds}s, ${gpt.outputTokens} tokens): "${gpt.text.slice(0, 80)}..."`);
    console.log('');

    comparisons.push({
      templateName: t.name,
      substitutedPrompt: prompt,
      claude: {
        response: claude.text,
        responseTimeSeconds: claude.seconds,
        tokenUsage: { input: claude.inputTokens, output: claude.outputTokens },
      },
      gpt: {
        response: gpt.text,
        responseTimeSeconds: gpt.seconds,
        tokenUsage: { input: gpt.inputTokens, output: gpt.outputTokens },
      },
    });
  }

  const notes = comparisons.map((row) => {
    const longer =
      row.claude.response.length > row.gpt.response.length ? 'Claude' : 'GPT';
    const faster =
      row.claude.responseTimeSeconds < row.gpt.responseTimeSeconds ? 'Claude' : 'GPT';
    return {
      template: row.templateName,
      longerResponses: longer,
      fasterProvider: faster,
      claudeChars: row.claude.response.length,
      gptChars: row.gpt.response.length,
    };
  });

  const payload = {
    generatedAt: new Date().toISOString(),
    notes,
    kenyanContext:
      'After reading both replies, note which one names Kenyan prices, places, slang, or M-Pesa more naturally. That is the more relevant local context.',
    comparisons,
  };

  fs.mkdirSync('results', { recursive: true });
  fs.writeFileSync('results/comparison-results.json', JSON.stringify(payload, null, 2));
  console.log('Comparison saved to results/comparison-results.json');
}

function isOutOfCredits(err) {
  return /credit|billing|quota/i.test(err.message || '');
}

async function main() {
  if (!process.env.ANTHROPIC_API_KEY) {
    console.error('Missing ANTHROPIC_API_KEY in .env');
    process.exit(1);
  }

  await runTemplates();

  if (!process.env.OPENAI_API_KEY) {
    console.warn('Skipping bonus comparison: OPENAI_API_KEY is missing.');
    return;
  }

  await compareProviders();
}

main().catch((err) => {
  if (isOutOfCredits(err)) {
    console.error('\nStopped: API credit balance is too low.');
    console.error('Add Anthropic credits: https://console.anthropic.com/settings/billing');
    console.error('Add OpenAI credits (bonus): https://platform.openai.com/settings/organization/billing');
    console.error('Then re-run: npm run harness');
    process.exit(1);
  }
  console.error(err);
  process.exit(1);
});
