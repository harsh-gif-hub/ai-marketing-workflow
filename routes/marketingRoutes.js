const express = require('express');
const http = require('http');
const https = require('https');
const mongoose = require('mongoose');

const Campaign = require('../models/Campaign');
const User = require('../models/User');
const Order = require('../models/Order');

const router = express.Router();
const OLLAMA_BASE_URL = process.env.OLLAMA_BASE_URL || 'http://localhost:11434';
const OLLAMA_MODEL = process.env.OLLAMA_MODEL || 'llama3.2:3b';

const isValidObjectId = (id) => mongoose.Types.ObjectId.isValid(id);

const extractJson = (text) => {
  const cleanedText = text
    .replace(/```json/gi, '')
    .replace(/```/g, '')
    .trim();

  const jsonStart = cleanedText.indexOf('{');
  const jsonEnd = cleanedText.lastIndexOf('}');

  if (jsonStart === -1 || jsonEnd === -1) {
    throw new Error('The LLM response did not contain a JSON object.');
  }

  return JSON.parse(cleanedText.slice(jsonStart, jsonEnd + 1));
};

const postJson = (url, payload) => new Promise((resolve, reject) => {
  const parsedUrl = new URL(url);
  const client = parsedUrl.protocol === 'https:' ? https : http;
  const body = JSON.stringify(payload);

  const req = client.request(
    parsedUrl,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(body),
      },
    },
    (res) => {
      let data = '';

      res.on('data', (chunk) => {
        data += chunk;
      });

      res.on('end', () => {
        if (res.statusCode < 200 || res.statusCode >= 300) {
          reject(new Error(`Ollama returned status ${res.statusCode}: ${data}`));
          return;
        }

        try {
          resolve(JSON.parse(data));
        } catch (error) {
          reject(new Error(`Unable to parse Ollama response: ${error.message}`));
        }
      });
    }
  );

  req.on('error', reject);
  req.write(body);
  req.end();
});

const generateMarketingCopy = async (prompt) => {
  const result = await postJson(`${OLLAMA_BASE_URL}/api/generate`, {
    model: OLLAMA_MODEL,
    prompt,
    stream: false,
    format: 'json',
  });

  const responseText = result.response || '';
  const parsed = extractJson(responseText);

  return {
    subjectLine: parsed.subjectLine || parsed.generatedSubjectLine,
    bodyContent: parsed.bodyContent || parsed.generatedBodyContent,
  };
};

router.post('/generate/cross-sell', async (req, res) => {
  try {
    const { userId, orderId } = req.body;

    if (!isValidObjectId(userId) || !isValidObjectId(orderId)) {
      return res.status(400).json({ message: 'Valid userId and orderId are required.' });
    }

    const [user, order] = await Promise.all([
      User.findById(userId).lean(),
      Order.findById(orderId).lean(),
    ]);

    if (!user || !order) {
      return res.status(404).json({ message: 'User or order not found.' });
    }

    const prompt = `
You are an expert ecommerce lifecycle marketer.

Create a personalized cross-sell email for this customer.

Customer:
- Name: ${user.name || user.firstName || 'Customer'}
- Email: ${user.email || 'Unknown'}

Recent order:
${JSON.stringify(order, null, 2)}

Return only valid JSON in this exact shape:
{
  "subjectLine": "short email subject line",
  "bodyContent": "email body copy with a clear product recommendation and CTA"
}
`;

    const generatedCopy = await generateMarketingCopy(prompt);

    if (!generatedCopy.subjectLine || !generatedCopy.bodyContent) {
      return res.status(502).json({ message: 'The LLM response was missing required copy fields.' });
    }

    const campaign = await Campaign.create({
      campaignType: 'Cross-Sell',
      status: 'Draft',
      targetUser: user._id,
      relatedOrder: order._id,
      triggerSource: 'recent-purchase',
      triggerMetadata: {
        orderId: order._id,
      },
      generatedSubjectLine: generatedCopy.subjectLine,
      generatedBodyContent: generatedCopy.bodyContent,
    });

    return res.status(201).json(campaign);
  } catch (error) {
    return res.status(500).json({
      message: 'Failed to generate cross-sell campaign.',
      error: error.message,
    });
  }
});

router.post('/generate/abandonment', async (req, res) => {
  try {
    const { userId, cart } = req.body;

    if (!isValidObjectId(userId)) {
      return res.status(400).json({ message: 'A valid userId is required.' });
    }

    if (!cart || !Array.isArray(cart.items) || cart.items.length === 0) {
      return res.status(400).json({ message: 'Cart details with at least one item are required.' });
    }

    const user = await User.findById(userId).lean();

    if (!user) {
      return res.status(404).json({ message: 'User not found.' });
    }

    const prompt = `
You are an ecommerce retention marketer writing urgent but respectful SMS copy.

Create a cart-abandonment message for this customer.

Customer:
- Name: ${user.name || user.firstName || 'Customer'}
- Phone: ${user.phone || 'Unknown'}

Cart:
${JSON.stringify(cart, null, 2)}

Constraints:
- SMS-friendly body under 320 characters
- Include urgency
- Include a clear call to action
- Do not sound spammy

Return only valid JSON in this exact shape:
{
  "subjectLine": "short internal label for the SMS",
  "bodyContent": "SMS message body"
}
`;

    const generatedCopy = await generateMarketingCopy(prompt);

    if (!generatedCopy.subjectLine || !generatedCopy.bodyContent) {
      return res.status(502).json({ message: 'The LLM response was missing required copy fields.' });
    }

    const campaign = await Campaign.create({
      campaignType: 'Cart-Abandonment',
      status: 'Draft',
      targetUser: user._id,
      triggerSource: 'abandoned-cart',
      triggerMetadata: {
        cart,
      },
      generatedSubjectLine: generatedCopy.subjectLine,
      generatedBodyContent: generatedCopy.bodyContent,
    });

    return res.status(201).json(campaign);
  } catch (error) {
    return res.status(500).json({
      message: 'Failed to generate cart-abandonment campaign.',
      error: error.message,
    });
  }
});

router.get('/campaigns', async (req, res) => {
  try {
    const campaigns = await Campaign.find()
      .populate('targetUser', 'name firstName lastName email phone')
      .populate('relatedOrder')
      .sort({ createdAt: -1 })
      .lean();

    return res.json(campaigns);
  } catch (error) {
    return res.status(500).json({
      message: 'Failed to fetch campaigns.',
      error: error.message,
    });
  }
});

router.patch('/campaigns/:campaignId/send', async (req, res) => {
  try {
    const { campaignId } = req.params;
    const { approvedBy } = req.body;

    if (!isValidObjectId(campaignId)) {
      return res.status(400).json({ message: 'A valid campaignId is required.' });
    }

    if (approvedBy && !isValidObjectId(approvedBy)) {
      return res.status(400).json({ message: 'approvedBy must be a valid user id when provided.' });
    }

    const now = new Date();
    const campaign = await Campaign.findByIdAndUpdate(
      campaignId,
      {
        status: 'Sent',
        approvedBy: approvedBy || null,
        approvedAt: now,
        sentAt: now,
      },
      {
        new: true,
        runValidators: true,
      }
    )
      .populate('targetUser', 'name firstName lastName email phone')
      .populate('relatedOrder');

    if (!campaign) {
      return res.status(404).json({ message: 'Campaign not found.' });
    }

    return res.json(campaign);
  } catch (error) {
    return res.status(500).json({
      message: 'Failed to approve and send campaign.',
      error: error.message,
    });
  }
});

module.exports = router;
