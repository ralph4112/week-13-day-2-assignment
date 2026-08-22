// AI-assisted: one Anthropic client, then four pattern demos that log comparisons to the console.
require('dotenv').config();
const Anthropic = require('@anthropic-ai/sdk');

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
const MODEL = 'claude-sonnet-4-20250514';

// Shared Claude call used by all four patterns. Skip system when we want a generic (no-role) prompt.
async function askClaude(system, userMessage, { temperature, maxTokens }) {
  const params = {
    model: MODEL,
    max_tokens: maxTokens,
    temperature,
    messages: [{ role: 'user', content: userMessage }],
  };
  if (system) params.system = system;
  const response = await client.messages.create(params);
  return response.content[0].text;
}

async function fewShotClassification() {
  console.log('=== Pattern 1: Few-Shot Classification ===\n');

  const system =
    'You classify customer messages. Respond with only the category name. No explanation.';

  // Three examples live in the same user message (not as extra chat turns).
  const fewShotBlock = `Classify the customer message into exactly one category: complaint, inquiry, praise, bug_report, or feature_request.

Example 1: "Your app crashes when I try to check my balance" -> bug_report
Example 2: "How do I link my M-Pesa to your app?" -> inquiry
Example 3: "Best delivery service in Nairobi! Always on time" -> praise

Now classify this message: `;

  const tests = [
    "I've been waiting 3 days for my refund",
    'Can I pay with Airtel Money?',
    'The new update is fantastic, love the dark mode!',
    'Every time I upload a photo the app freezes',
    'It would be great if you added a Swahili language option',
  ];

  for (const message of tests) {
    const reply = await askClaude(system, `${fewShotBlock}"${message}"`, {
      temperature: 0,
      maxTokens: 10,
    });
    const category = reply.trim().split(/\s+/)[0];
    console.log(`"${message}" -> ${category}`);
  }
}

async function chainOfThought() {
  console.log('\n=== Pattern 2: Chain-of-Thought ===\n');

  const problem =
    'A mama mboga in Gikomba market buys 50kg of tomatoes at 80 KES/kg. She loses 10% to spoilage. She sells the remaining tomatoes at 150 KES/kg. Her daily stall rent is 500 KES and she pays a helper 300 KES/day. What is her daily profit?';

  const withCot = await askClaude(
    'You are a careful business maths tutor.',
    `${problem}\n\nThink through this step by step, showing your calculations at each stage, then give the final answer.`,
    { temperature: 0, maxTokens: 800 }
  );

  const withoutCot = await askClaude(
    'You are a careful business maths tutor.',
    `${problem}\n\nGive only the final daily profit in KES. No working.`,
    { temperature: 0, maxTokens: 800 }
  );

  console.log('WITH CoT:');
  console.log(withCot);
  console.log('\nWITHOUT CoT:');
  console.log(withoutCot);
  console.log(
    '\nComparison: Expected profit is 1,950 KES (cost 4,000 + expenses 800, revenue 6,750). CoT shows each stage so a wrong step is easy to spot. Direct-answer mode is shorter but you cannot see where a mistake happened if the number is off.'
  );
}

async function rolePrompting() {
  console.log('\n=== Pattern 3: Role Prompting ===\n');

  const question =
    'Design the database schema for an M-Pesa-like mobile money system. Include the core tables, their relationships, and explain your indexing strategy.';

  const withRole = await askClaude(
    'You are a senior database architect with 15 years of experience designing systems for East African fintechs. You have shipped ledgers for mobile money, agency banking, and high-volume M-Pesa-style wallets. Be specific about Kenyan constraints: phone numbers as identifiers, agent floats, reversal windows, and CBK-style audit needs.',
    question,
    { temperature: 0.5, maxTokens: 1500 }
  );

  const withoutRole = await askClaude(
    undefined,
    question,
    { temperature: 0.5, maxTokens: 1500 }
  );

  console.log('WITH role:');
  console.log(withRole);
  console.log('\nWITHOUT role:');
  console.log(withoutRole);
  console.log(
    '\nObservation: Role prompting should produce more specific, industry-relevant output (wallet ledgers, agent tables, MSISDN indexes) compared with a generic schema dump.'
  );
}

// Pull markdown/plain bullets out of a reply so we can count them and their words.
function extractBullets(text) {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => /^[-*•]/.test(line) || /^\d+[.)]/.test(line))
    .map((line) => line.replace(/^[-*•]\s*/, '').replace(/^\d+[.)]\s*/, ''));
}

function wordCount(text) {
  return text.split(/\s+/).filter(Boolean).length;
}

async function constraintPrompting() {
  console.log('\n=== Pattern 4: Constraint Prompting ===\n');

  const system =
    'You are a business consultant. You MUST respond with exactly 3 bullet points. Each bullet point MUST be under 50 words. No introductions, no conclusions, just the 3 bullets.';

  const questions = [
    'What are the key challenges for tech startups in Nairobi?',
    'How can a Nairobi kiosk owner start accepting mobile money with low fees?',
    'What should a junior developer in Kenya learn in their first 90 days on the job?',
  ];

  for (const question of questions) {
    const reply = await askClaude(system, question, { temperature: 0.5, maxTokens: 300 });
    const bullets = extractBullets(reply);

    console.log(`Question: "${question}"`);
    bullets.forEach((bullet, i) => {
      const words = wordCount(bullet);
      const pass = words < 50 ? 'PASS (under 50)' : 'FAIL (50+)';
      console.log(`- Bullet ${i + 1} (${words} words): "${bullet}"  ${pass}`);
    });

    const countPass = bullets.length === 3 ? 'PASS' : 'FAIL';
    console.log(`Bullet count: ${bullets.length}  ${countPass}`);
    if (bullets.length !== 3) {
      console.log('Raw response:\n' + reply);
    }
    console.log('');
  }
}

function isOutOfCredits(err) {
  return /credit|billing|quota/i.test(err.message || '');
}

async function main() {
  if (!process.env.ANTHROPIC_API_KEY) {
    console.error('Missing ANTHROPIC_API_KEY in .env');
    process.exit(1);
  }

  await fewShotClassification();
  await chainOfThought();
  await rolePrompting();
  await constraintPrompting();
}

main().catch((err) => {
  if (isOutOfCredits(err)) {
    console.error('\nStopped: Anthropic credit balance is too low.');
    console.error('Add credits at https://console.anthropic.com/settings/billing then re-run: npm run patterns');
    process.exit(1);
  }
  console.error(err);
  process.exit(1);
});
