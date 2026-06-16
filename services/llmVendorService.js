/**
 * Dual-Engine AI Vendor Negotiation Service for Workflow 4.
 *
 * Execution priority:
 *   1. LLM_MODE=cloud  -> Groq Cloud API (fast, needs GROQ_API_KEY)
 *   2. LLM_MODE=local  -> Ollama local instance
 *   3. Fallback        -> Rule-based scoring if AI fails
 *
 * No external dependencies - uses Node.js native fetch().
 */

const SYSTEM_INSTRUCTION = [
  'You are an autonomous procurement AI for an ecommerce supply chain.',
  'Your job is to parse vendor quotation replies and compare vendors objectively.',
  'You extract structured data from free-text vendor emails and score vendors based on price, delivery speed, and reliability.',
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
      const delay = 2000 * Math.pow(2, attempt - 1);
      console.warn(`[VENDOR] Rate limited or server error (${response.status}). Retrying in ${delay / 1000}s...`);
      await sleep(delay);
    } else {
      const errorBody = await response.text();
      throw new Error(`API ${response.status}: ${errorBody}`);
    }
  }
}

// ─── Call LLM (Groq or Ollama) ───────────────────────────────
async function callLLM(userPrompt) {
  const mode = process.env.LLM_MODE || 'local';

  if (mode === 'cloud') {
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
        max_tokens: 500
      })
    });

    const data = await response.json();
    if (!data.choices || !data.choices[0] || !data.choices[0].message) {
      throw new Error('Groq returned an unexpected response structure.');
    }
    return JSON.parse(data.choices[0].message.content);

  } else {
    // Ollama local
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
    return JSON.parse(data.response);
  }
}

// ─── Parse a vendor's raw reply text into structured fields ──
async function parseVendorQuotation(rawReplyText, productName, quantityNeeded) {
  const userPrompt = [
    `Parse the following vendor reply for a purchase of ${quantityNeeded} units of "${productName}".`,
    'Extract the key commercial terms.',
    '',
    'Vendor Reply:',
    '"""',
    rawReplyText,
    '"""',
    '',
    'Instructions:',
    '1. Extract pricePerUnit (number, per unit cost in INR or USD).',
    '2. Extract totalCost (number, total cost for the full order).',
    '3. Extract deliveryDays (number, how many days for delivery).',
    '4. Extract warranty (string, warranty terms if mentioned, else empty string).',
    '5. Extract notes (string, any important terms or conditions).',
    '6. If a field is not mentioned, set it to null.',
    '',
    'Respond ONLY with valid JSON:',
    '{ "pricePerUnit": <number|null>, "totalCost": <number|null>, "deliveryDays": <number|null>, "warranty": "<string>", "notes": "<string>" }'
  ].join('\n');

  try {
    const result = await callLLM(userPrompt);
    console.log(`[VENDOR] Parsed quotation for "${productName}" successfully.`);
    return {
      pricePerUnit: result.pricePerUnit || null,
      totalCost: result.totalCost || null,
      deliveryDays: result.deliveryDays || null,
      warranty: String(result.warranty || '').trim(),
      notes: String(result.notes || '').trim(),
      parsedByAI: true
    };
  } catch (error) {
    console.error('[VENDOR] Parse error:', error.message);
    return {
      pricePerUnit: null,
      totalCost: null,
      deliveryDays: null,
      warranty: '',
      notes: 'AI parsing failed — please fill in manually.',
      parsedByAI: false
    };
  }
}

// ─── Compare all quotations and pick the best vendor ─────────
async function compareVendors(quotations, productName, quantityNeeded) {
  if (!quotations || quotations.length === 0) {
    throw new Error('No quotations to compare.');
  }

  // Fallback if only 1 vendor
  if (quotations.length === 1) {
    return computeFallbackComparison(quotations);
  }

  const quotationSummaries = quotations.map((q, i) => [
    `Vendor ${i + 1}: ${q.vendorName}`,
    `  Price/Unit : ${q.pricePerUnit != null ? q.pricePerUnit : 'Unknown'}`,
    `  Total Cost : ${q.totalCost != null ? q.totalCost : 'Unknown'}`,
    `  Delivery   : ${q.deliveryDays != null ? q.deliveryDays + ' days' : 'Unknown'}`,
    `  Warranty   : ${q.warranty || 'None'}`,
    `  Notes      : ${q.notes || 'None'}`,
  ].join('\n')).join('\n\n');

  const userPrompt = [
    `Compare these ${quotations.length} vendor quotations for ${quantityNeeded} units of "${productName}".`,
    'Score each vendor from 0 to 100 (higher = better). Consider: price (40%), delivery speed (35%), warranty/reliability (25%).',
    '',
    quotationSummaries,
    '',
    'Instructions:',
    '1. Score each vendor and give a 1-sentence reason.',
    '2. Pick the best overall vendor by name.',
    '3. Give a 2-sentence summary of your recommendation.',
    '',
    'Respond ONLY with valid JSON:',
    '{',
    '  "scores": [{ "vendorName": "<name>", "score": <0-100>, "reasoning": "<1 sentence>" }],',
    '  "recommendedVendor": "<vendor name>",',
    '  "comparisonSummary": "<2 sentence summary>"',
    '}'
  ].join('\n');

  try {
    const result = await callLLM(userPrompt);
    console.log(`[VENDOR] AI compared ${quotations.length} vendors for "${productName}". Recommended: ${result.recommendedVendor}`);
    return {
      scores: result.scores || [],
      recommendedVendor: String(result.recommendedVendor || '').trim(),
      comparisonSummary: String(result.comparisonSummary || '').trim(),
      source: process.env.LLM_MODE === 'cloud' ? 'ai-cloud' : 'ai-local'
    };
  } catch (error) {
    console.error('[VENDOR] Compare error:', error.message);
    console.log('[VENDOR][FALLBACK] Using rule-based comparison.');
    return computeFallbackComparison(quotations);
  }
}

// ─── Fallback: rule-based scoring when AI fails ──────────────
function computeFallbackComparison(quotations) {
  const scored = quotations.map((q) => {
    let score = 50; // base score

    // Price score: lower price = higher score (up to 40 pts)
    const pricesKnown = quotations.filter((x) => x.pricePerUnit != null);
    if (q.pricePerUnit != null && pricesKnown.length > 0) {
      const minPrice = Math.min(...pricesKnown.map((x) => x.pricePerUnit));
      const maxPrice = Math.max(...pricesKnown.map((x) => x.pricePerUnit));
      const range = maxPrice - minPrice || 1;
      score += Math.round(((maxPrice - q.pricePerUnit) / range) * 40);
    }

    // Delivery score: fewer days = higher score (up to 35 pts)
    const deliveriesKnown = quotations.filter((x) => x.deliveryDays != null);
    if (q.deliveryDays != null && deliveriesKnown.length > 0) {
      const minDays = Math.min(...deliveriesKnown.map((x) => x.deliveryDays));
      const maxDays = Math.max(...deliveriesKnown.map((x) => x.deliveryDays));
      const range = maxDays - minDays || 1;
      score += Math.round(((maxDays - q.deliveryDays) / range) * 35);
    }

    // Warranty bonus: +10 if warranty mentioned
    if (q.warranty && q.warranty.trim().length > 0) score += 10;

    return {
      vendorName: q.vendorName,
      score: Math.min(100, Math.max(0, score)),
      reasoning: `Rule-based score: price ₹${q.pricePerUnit || '?'}/unit, ${q.deliveryDays || '?'} day delivery.`
    };
  });

  scored.sort((a, b) => b.score - a.score);
  const best = scored[0];

  return {
    scores: scored,
    recommendedVendor: best.vendorName,
    comparisonSummary: `Fallback rule-based comparison selected ${best.vendorName} with a score of ${best.score}/100. This is based on price, delivery speed, and warranty terms.`,
    source: 'fallback-rules'
  };
}

module.exports = { parseVendorQuotation, compareVendors, computeFallbackComparison };
