/**
 * Dual-Engine AI Forecasting Service for Workflow 3.
 *
 * Execution priority:
 *   1. LLM_MODE=cloud  -> Groq Cloud API (fast, needs GROQ_API_KEY)
 *   2. LLM_MODE=local  -> Ollama local instance
 *   3. Fallback        -> Deterministic burn-rate math if AI fails
 *
 * No external dependencies - uses Node.js native fetch().
 */

const SYSTEM_INSTRUCTION = [
  'You are an autonomous supply-chain procurement analyst AI.',
  'Your job is to predict stock shortages based on inventory data and sales velocity.',
  'You analyze trends, detect acceleration in demand, and flag items at risk of stockout.',
  'Always respond strictly in JSON format matching the required structure.'
].join(' ');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function fetchWithRetry(url, options, maxRetries = 3) {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    const response = await fetch(url, options);
    if (response.ok) return response;
    
    if (response.status === 429 || response.status >= 500) {
      if (attempt === maxRetries) {
        const errorBody = await response.text();
        throw new Error(`API ${response.status}: ${errorBody}`);
      }
      // Exponential backoff: 2s, 4s, 8s
      const delay = 2000 * Math.pow(2, attempt - 1);
      console.warn(`[PROCUREMENT] Rate limited or server error (${response.status}). Retrying in ${delay / 1000}s...`);
      await sleep(delay);
    } else {
      const errorBody = await response.text();
      throw new Error(`API ${response.status}: ${errorBody}`);
    }
  }
}

function buildUserPrompt(product, salesHistory) {
  // Pre-compute burn rate so the LLM has anchored numbers to reason from
  const totalSales = salesHistory.reduce((a, b) => a + b, 0);
  const avgWeeklySales = totalSales / (salesHistory.length || 1);
  const dailyBurnRate = avgWeeklySales / 7;
  const mathEstimate = dailyBurnRate > 0
    ? Math.round(product.stock / dailyBurnRate)
    : 999;

  // Detect trend: is demand increasing, decreasing, or flat?
  const recent = salesHistory.slice(-2);
  const older = salesHistory.slice(0, 2);
  const recentAvg = recent.reduce((a, b) => a + b, 0) / (recent.length || 1);
  const olderAvg = older.reduce((a, b) => a + b, 0) / (older.length || 1);
  const trend = recentAvg > olderAvg * 1.1
    ? 'INCREASING (demand is accelerating)'
    : recentAvg < olderAvg * 0.9
    ? 'DECREASING (demand is slowing)'
    : 'STABLE';

  return [
    'Analyze this inventory data and predict when we will run out of stock:',
    '',
    `Product Name    : ${product.name}`,
    `Current Stock   : ${product.stock} units`,
    `Weekly Sales    : ${JSON.stringify(salesHistory)} (oldest → newest)`,
    `Avg Weekly Sales: ${avgWeeklySales.toFixed(1)} units/week`,
    `Daily Burn Rate : ${dailyBurnRate.toFixed(2)} units/day`,
    `Math Estimate   : ${mathEstimate} days until stockout`,
    `Demand Trend    : ${trend}`,
    '',
    'Instructions:',
    '1. Use the math estimate as your base. Adjust it if the trend strongly justifies it.',
    '2. Do NOT return a value wildly different from the math estimate without clear justification.',
    '3. Return daysRemaining as a positive integer (0 if already out of stock).',
    '4. Provide a 2-sentence reasoning explaining the trend and your prediction.',
    '',
    'Respond ONLY with valid JSON:',
    '{ "daysRemaining": <integer>, "reasoning": "<2 sentences>" }'
  ].join('\n');
}

async function predictShortage(product, salesHistory, forceFallback = false) {
  if (forceFallback) {
    return computeFallback(product, salesHistory);
  }

  const mode = process.env.LLM_MODE || 'local';
  const userPrompt = buildUserPrompt(product, salesHistory);
  let source = mode === 'cloud' ? 'ai-cloud' : 'ai-local';

  try {
    let resultJSON;

    if (mode === 'cloud') {
      // ─── Groq Cloud (OpenAI-compatible) ───────────────────
      const groqKey = process.env.GROQ_API_KEY;
      if (!groqKey || groqKey.startsWith('gsk_your')) {
        throw new Error('GROQ_API_KEY is not configured. Falling back.');
      }

      const response = await fetchWithRetry('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${groqKey}`
        },
        body: JSON.stringify({
          model: process.env.CLOUD_LLM_MODEL || 'llama-3.1-8b-instant',
          messages: [
            { role: 'system', content: SYSTEM_INSTRUCTION },
            { role: 'user', content: userPrompt }
          ],
          response_format: { type: 'json_object' },
          temperature: 0.2,
          max_tokens: 300
        })
      });

      const data = await response.json();
      if (!data.choices || !data.choices[0] || !data.choices[0].message) {
        throw new Error('Groq returned an unexpected response structure.');
      }
      resultJSON = JSON.parse(data.choices[0].message.content);

    } else {
      // ─── Ollama Local ─────────────────────────────────────
      const ollamaUrl = process.env.OLLAMA_BASE_URL || 'http://localhost:11434';
      const ollamaModel = process.env.OLLAMA_MODEL || 'llama3.1:8b';

      const fullPrompt = `${SYSTEM_INSTRUCTION}\n\n${userPrompt}`;

      const response = await fetchWithRetry(`${ollamaUrl}/api/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: ollamaModel,
          prompt: fullPrompt,
          system: SYSTEM_INSTRUCTION,
          stream: false,
          format: 'json',
          options: { temperature: 0.2 }
        })
      });

      const data = await response.json();
      resultJSON = JSON.parse(data.response);
    }

    console.log(`[PROCUREMENT][${source.toUpperCase()}] AI prediction for "${product.name}": ${resultJSON.daysRemaining} days`);
    return processPredictionResult(resultJSON, source);

  } catch (error) {
    console.error(`[PROCUREMENT][${mode.toUpperCase()}] AI Error:`, error.message);
    console.log(`[PROCUREMENT][FALLBACK] Using math engine for "${product.name}"`);

    // Safety-net: deterministic burn-rate math fallback
    return computeFallback(product, salesHistory);
  }
}

function processPredictionResult(result, source) {
  const days = Math.max(0, parseInt(result.daysRemaining, 10) || 0);

  let urgency = 'low';
  if (days <= 3) urgency = 'critical';
  else if (days <= 7) urgency = 'medium';

  return {
    daysRemaining: days,
    reasoning: String(result.reasoning || '').trim() || 'No reasoning provided.',
    urgency,
    source
  };
}

function computeFallback(product, salesHistory) {
  const totalSales = salesHistory.reduce((a, b) => a + b, 0);
  const avgWeeklySales = totalSales / (salesHistory.length || 1);
  const dailyBurnRate = avgWeeklySales / 7;
  const rawDays = dailyBurnRate > 0 ? Math.round(product.stock / dailyBurnRate) : 999;
  const daysRemaining = Math.max(0, rawDays);

  let urgency = 'low';
  if (daysRemaining <= 3) urgency = 'critical';
  else if (daysRemaining <= 7) urgency = 'medium';

  return {
    daysRemaining,
    reasoning: `Fallback math engine: avg ${avgWeeklySales.toFixed(1)} units/week, ~${dailyBurnRate.toFixed(1)} units/day burn rate. Estimated ${daysRemaining} days of stock remaining.`,
    urgency,
    source: 'fallback-math'
  };
}

module.exports = { predictShortage, computeFallback };
