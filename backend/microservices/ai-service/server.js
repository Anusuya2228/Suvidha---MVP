require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { Pool } = require('pg');
const Redis = require('ioredis');
const axios = require('axios');
const { v4: uuidv4 } = require('uuid');
const fs = require('fs');
const path = require('path');

const app = express();
app.use(cors());
app.use(express.json());

const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '5432'),
  database: process.env.DB_NAME || 'suvidha',
  user: process.env.DB_USER || 'suvidha_user',
  password: process.env.DB_PASSWORD || 'suvidha_pass',
});

const redis = new Redis(process.env.REDIS_URL || 'redis://localhost:6379');

const OPENAI_API_KEY = process.env.OPENAI_API_KEY;
const OLLAMA_URL = process.env.OLLAMA_URL || 'http://localhost:11434';

const DEPARTMENTS = ['Electricity', 'Water Supply', 'Roads & Infrastructure', 'Sanitation', 'Parks & Recreation', 'Building & Planning', 'Transport', 'Social Welfare', 'Revenue', 'General'];

// ── LLM helpers ──────────────────────────────────────────────────────────────

async function generateEmbedding(text) {
  if (OPENAI_API_KEY) {
    const res = await axios.post('https://api.openai.com/v1/embeddings',
      { model: 'text-embedding-3-small', input: text },
      { headers: { Authorization: `Bearer ${OPENAI_API_KEY}` }, timeout: 10000 }
    );
    return res.data.data[0].embedding;
  }
  // HuggingFace free fallback — returns a simple hash-based pseudo-embedding
  // (works for demo; replace with real embedding model for production)
  const hash = Array.from(text).reduce((acc, c) => acc + c.charCodeAt(0), 0);
  return Array.from({ length: 1536 }, (_, i) => Math.sin(hash + i) * 0.1);
}

async function generateChatResponse(messages) {
  if (OPENAI_API_KEY) {
    const res = await axios.post('https://api.openai.com/v1/chat/completions',
      { model: 'gpt-4o-mini', messages, max_tokens: 500 },
      { headers: { Authorization: `Bearer ${OPENAI_API_KEY}` }, timeout: 10000 }
    );
    return res.data.choices[0].message.content;
  }

  // HuggingFace free API fallback
  const HF_API_KEY = process.env.HF_API_KEY || '';
  const userMessage = messages[messages.length - 1]?.content || '';
  const systemContext = messages.find(m => m.role === 'system')?.content || '';

  try {
    const prompt = `${systemContext}\n\nUser: ${userMessage}\nAssistant:`;
    const res = await axios.post(
      'https://api-inference.huggingface.co/models/google/flan-t5-base',
      { inputs: prompt, parameters: { max_new_tokens: 200 } },
      {
        headers: HF_API_KEY ? { Authorization: `Bearer ${HF_API_KEY}` } : {},
        timeout: 15000
      }
    );
    const output = res.data;
    if (Array.isArray(output) && output[0]?.generated_text) {
      return output[0].generated_text;
    }
    if (typeof output === 'string') return output;
  } catch (hfErr) {
    console.warn('HuggingFace API failed:', hfErr.message);
  }

  // Final fallback: rule-based responses from FAQ
  return null; // caller handles null by using FAQ answer directly
}

// ── POST /ai/faq/reindex ──────────────────────────────────────────────────────
app.post('/ai/faq/reindex', async (req, res) => {
  try {
    const faqData = JSON.parse(fs.readFileSync(path.join(__dirname, 'faq/data.json'), 'utf8'));
    let indexed = 0;
    for (const faq of faqData) {
      const embedding = await generateEmbedding(`${faq.question} ${faq.answer}`);
      await pool.query(
        `INSERT INTO faq_embeddings (faq_id, question, answer, category, embedding)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT DO NOTHING`,
        [faq.faqId, faq.question, faq.answer, faq.category, JSON.stringify(embedding)]
      );
      indexed++;
    }
    return res.json({ success: true, data: { indexed } });
  } catch (err) {
    console.error('Reindex error:', err.message);
    return res.status(500).json({ success: false, error: 'Reindex failed: ' + err.message });
  }
});

// ── POST /ai/chat ─────────────────────────────────────────────────────────────
app.post('/ai/chat', async (req, res) => {
  const { message, lang = 'en', sessionId: incomingSessionId } = req.body;
  if (!message) return res.status(400).json({ success: false, error: 'message is required' });

  const sessionId = incomingSessionId || uuidv4();
  const sessionKey = `chat:session:${sessionId}`;

  try {
    // Get conversation history (last 10 pairs = 20 messages)
    const historyRaw = await redis.get(sessionKey);
    let history = historyRaw ? JSON.parse(historyRaw) : [];
    if (history.length > 20) history = history.slice(-20);

    // Generate embedding for user message (or use keyword fallback)
    let sources = [];
    let contextText = '';
    try {
      const embedding = await generateEmbedding(message);
      const result = await pool.query(
        `SELECT question, answer, category, 1 - (embedding <=> $1::vector) AS similarity
         FROM faq_embeddings
         WHERE 1 - (embedding <=> $1::vector) > 0.7
         ORDER BY similarity DESC
         LIMIT 5`,
        [JSON.stringify(embedding)]
      );
      sources = result.rows;
    } catch (embErr) {
      // Fallback: simple keyword search when embeddings fail
      const keyword = message.toLowerCase();
      const kwResult = await pool.query(
        `SELECT question, answer, category FROM faq_embeddings
         WHERE LOWER(question) LIKE '%' || $1 || '%' OR LOWER(answer) LIKE '%' || $1 || '%'
         LIMIT 5`,
        [keyword.split(' ').find(w => w.length > 3) || '']
      );
      sources = kwResult.rows;
    }
    if (sources.length > 0) {
      contextText = sources.map(r => `Q: ${r.question}\nA: ${r.answer}`).join('\n\n');
    }

    const langInstructions = { en: 'Respond in English.', hi: 'हिंदी में जवाब दें।', ta: 'தமிழில் பதில் அளிக்கவும்.' };
    const systemPrompt = `You are SUVIDHA, a helpful civic services assistant. ${langInstructions[lang] || langInstructions.en}
${contextText ? `\nRelevant information:\n${contextText}` : ''}
If you cannot answer from the provided information, direct the user to the relevant service page or call the helpline at 1800-XXX-XXXX.`;

    const messages = [
      { role: 'system', content: systemPrompt },
      ...history,
      { role: 'user', content: message },
    ];

    let reply;
    try {
      reply = await generateChatResponse(messages);
    } catch (llmErr) {
      reply = null;
    }

    // If LLM unavailable, use best FAQ answer or fallback message
    if (!reply) {
      if (sources.length > 0) {
        reply = sources[0].answer;
      } else {
        reply = lang === 'hi'
          ? 'माफ़ करें, मैं अभी उपलब्ध नहीं हूं। कृपया हेल्पलाइन 1800-XXX-XXXX पर कॉल करें।'
          : lang === 'ta'
          ? 'மன்னிக்கவும், நான் இப்போது கிடைக்கவில்லை. தயவுசெய்து 1800-XXX-XXXX என்ற உதவி எண்ணை அழைக்கவும்.'
          : 'I\'m sorry, I\'m currently unavailable. Please call our helpline at 1800-XXX-XXXX or visit the relevant service page.';
      }
    }

    // Update history
    history.push({ role: 'user', content: message }, { role: 'assistant', content: reply });
    if (history.length > 20) history = history.slice(-20);
    await redis.set(sessionKey, JSON.stringify(history), 'EX', 1800);

    return res.json({ success: true, data: { reply, sources: sources.map(s => ({ question: s.question, category: s.category })), sessionId } });
  } catch (err) {
    console.error('Chat error:', err.message);
    return res.status(504).json({ success: false, error: 'AI service temporarily unavailable.' });
  }
});

// ── POST /ai/categorize ───────────────────────────────────────────────────────
app.post('/ai/categorize', async (req, res) => {
  const { description } = req.body;
  if (!description) return res.status(400).json({ success: false, error: 'description is required' });

  try {
    const prompt = `Classify this civic grievance into exactly one department. Return JSON only: {"department": "<dept>", "confidence": <0.0-1.0>}
Departments: ${DEPARTMENTS.join(', ')}
Grievance: "${description}"`;

    const messages = [{ role: 'user', content: prompt }];
    let result;
    try {
      const raw = await generateChatResponse(messages);
      const jsonMatch = raw.match(/\{[^}]+\}/);
      result = jsonMatch ? JSON.parse(jsonMatch[0]) : null;
    } catch { result = null; }

    if (!result || !DEPARTMENTS.includes(result.department)) {
      result = { department: 'General', confidence: 0.5 };
    }
    result.confidence = Math.min(1, Math.max(0, parseFloat(result.confidence) || 0.5));

    return res.json({ success: true, data: result });
  } catch (err) {
    return res.json({ success: true, data: { department: 'General', confidence: 0.5 } });
  }
});

// ── POST /ai/categorize/batch ─────────────────────────────────────────────────
app.post('/ai/categorize/batch', async (req, res) => {
  const { descriptions } = req.body;
  if (!Array.isArray(descriptions) || descriptions.length === 0) return res.status(400).json({ success: false, error: 'descriptions array is required' });
  if (descriptions.length > 50) return res.status(400).json({ success: false, error: 'Maximum 50 descriptions per batch' });

  const results = await Promise.all(descriptions.map(async (desc) => {
    try {
      const prompt = `Classify: "${desc}". Return JSON: {"department": "<dept>", "confidence": <0.0-1.0>}. Departments: ${DEPARTMENTS.join(', ')}`;
      const raw = await generateChatResponse([{ role: 'user', content: prompt }]);
      const jsonMatch = raw.match(/\{[^}]+\}/);
      const parsed = jsonMatch ? JSON.parse(jsonMatch[0]) : null;
      if (parsed && DEPARTMENTS.includes(parsed.department)) return { department: parsed.department, confidence: Math.min(1, Math.max(0, parseFloat(parsed.confidence) || 0.5)) };
    } catch {}
    return { department: 'General', confidence: 0.5 };
  }));

  return res.json({ success: true, data: { results } });
});

// ── GET /ai/anomaly/:userId/:utilityType ──────────────────────────────────────
app.get('/ai/anomaly/:userId/:utilityType', async (req, res) => {
  const { userId, utilityType } = req.params;
  try {
    const result = await pool.query(
      `SELECT bill_month, consumption, amount FROM utility_consumption
       WHERE user_id = $1 AND utility_type = $2
       ORDER BY bill_month DESC LIMIT 6`,
      [userId, utilityType]
    );
    const records = result.rows;
    if (records.length < 3) return res.json({ success: true, data: { anomalies: [], alertHistory: [] } });

    const amounts = records.map(r => parseFloat(r.amount));
    const avg = amounts.reduce((a, b) => a + b, 0) / amounts.length;
    const anomalies = records.filter(r => Math.abs(parseFloat(r.amount) - avg) / avg > 0.30).map(r => ({
      billMonth: r.bill_month, actualAmount: r.amount, expectedRange: { min: Math.round(avg * 0.7), max: Math.round(avg * 1.3) }, deviation: Math.round(Math.abs(parseFloat(r.amount) - avg) / avg * 100) + '%',
    }));

    // 90th percentile dispute check
    const sorted = [...amounts].sort((a, b) => a - b);
    const p90 = sorted[Math.floor(sorted.length * 0.9)];
    const disputeCandidates = records.filter(r => parseFloat(r.amount) > p90).map(r => r.bill_month);

    return res.json({ success: true, data: { anomalies, disputeCandidates, alertHistory: [] } });
  } catch (err) {
    return res.status(500).json({ success: false, error: 'Anomaly detection failed' });
  }
});

const PORT = process.env.PORT || 3004;
if (require.main === module) app.listen(PORT, () => console.log(`AI service running on port ${PORT}`));
module.exports = { app, pool, redis };
