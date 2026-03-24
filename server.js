// ─────────────────────────────────────────────
//  Chatterbox — Node.js Backend
//  Setup:
//    npm install express cors @anthropic-ai/sdk dotenv
//    cp .env.example .env  → add your ANTHROPIC_API_KEY
//    node server.js
//  Open http://localhost:3000 in TWO browser tabs to chat!
// ─────────────────────────────────────────────

require('dotenv').config();
const express = require('express');
const cors    = require('cors');
const path    = require('path');
const Anthropic = require('@anthropic-ai/sdk');

const app  = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname)));   // serves index.html

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

// ── In-memory message store ──────────────────
// Each message: { id, sender, language, text, timestamp }
let messages = [];
let nextId   = 1;

// ── GET /api/messages?since=<id> ─────────────
// Returns all messages with id > since
app.get('/api/messages', (req, res) => {
  const since = parseInt(req.query.since) || 0;
  res.json({ messages: messages.filter(m => m.id > since) });
});

// ── POST /api/messages ───────────────────────
// Body: { sender, language, text }
app.post('/api/messages', (req, res) => {
  const { sender, language, text } = req.body;
  if (!sender || !text) return res.status(400).json({ error: 'sender and text required' });

  const msg = { id: nextId++, sender, language, text, timestamp: Date.now() };
  messages.push(msg);

  // Keep store bounded (last 200 messages)
  if (messages.length > 200) messages = messages.slice(-200);

  res.json({ ok: true, message: msg });
});

// ── POST /api/translate ──────────────────────
// Body: { text, targetLanguage }
app.post('/api/translate', async (req, res) => {
  const { text, targetLanguage = 'English' } = req.body;
  if (!text) return res.status(400).json({ error: 'text required' });

  if (!process.env.ANTHROPIC_API_KEY) {
    return res.status(500).json({ error: 'ANTHROPIC_API_KEY not set in .env' });
  }

  try {
    const response = await anthropic.messages.create({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 300,
      messages: [{
        role: 'user',
        content: `Translate the following to ${targetLanguage}. Reply with ONLY the translation, nothing else:\n\n"${text}"`,
      }],
    });
    res.json({ translation: response.content[0].text.trim() });
  } catch (err) {
    console.error('Translation error:', err.message);
    res.status(500).json({ error: err.message || 'Translation failed' });
  }
});

// ── GET /api/health ───────────────────────────
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok' });
});

// ── Start ─────────────────────────────────────
app.listen(PORT, () => {
  console.log(`\n💬 Chatterbox running → http://localhost:${PORT}`);
  console.log(`   Open this URL in two browser tabs to chat between users.`);
  console.log(`   API key: ${process.env.ANTHROPIC_API_KEY ? '✓ loaded' : '✗ missing — add to .env'}\n`);
});
