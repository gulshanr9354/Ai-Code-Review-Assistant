require('dotenv').config();
const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const path = require('path');

const { getUsers, saveUsers, getHistory, saveHistory } = require('./db');
const { callGroq, cleanJSON } = require('./groqClient');
const auth = require('./middleware/auth');

const app = express();
const PORT = process.env.PORT || 5000;
const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-change-me';

app.use(cors());
app.use(express.json({ limit: '2mb' }));

// Serve the frontend folder so the whole app runs from one URL
app.use(express.static(path.join(__dirname, '..', 'frontend')));

/* ------------------------- AUTH ------------------------- */

app.post('/api/auth/signup', (req, res) => {
  const { name, email, password } = req.body;
  if (!name || !email || !password) {
    return res.status(400).json({ error: 'Name, email and password are required.' });
  }
  if (password.length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters.' });
  }

  const users = getUsers();
  if (users.find((u) => u.email.toLowerCase() === email.toLowerCase())) {
    return res.status(409).json({ error: 'An account with this email already exists.' });
  }

  const hashed = bcrypt.hashSync(password, 10);
  const user = {
    id: Date.now().toString(),
    name,
    email,
    password: hashed,
    created_at: new Date().toISOString(),
  };
  users.push(user);
  saveUsers(users);

  const token = jwt.sign({ id: user.id, name: user.name, email: user.email }, JWT_SECRET, { expiresIn: '7d' });
  res.json({ token, user: { id: user.id, name: user.name, email: user.email } });
});

app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body;
  const users = getUsers();
  const user = users.find((u) => u.email.toLowerCase() === (email || '').toLowerCase());

  if (!user || !bcrypt.compareSync(password || '', user.password)) {
    return res.status(401).json({ error: 'Invalid email or password.' });
  }

  const token = jwt.sign({ id: user.id, name: user.name, email: user.email }, JWT_SECRET, { expiresIn: '7d' });
  res.json({ token, user: { id: user.id, name: user.name, email: user.email } });
});

app.get('/api/auth/me', auth, (req, res) => {
  res.json({ user: req.user });
});

/* ------------------------- ANALYZE ------------------------- */

app.post('/api/analyze', async (req, res) => {
  const { code, language } = req.body;
  if (!code || !code.trim()) {
    return res.status(400).json({ error: 'Please paste some code to analyze.' });
  }

  try {
    const messages = [
      {
        role: 'system',
        content: `You are a strict senior software engineer performing a code security and quality audit.
Respond with ONLY a raw JSON object (no markdown, no code fences) matching exactly this schema:
{
  "overall_score": number (0-100),
  "completeness_score": number (0-100),
  "summary": string (2-4 sentences),
  "findings": [
    { "severity": "CRITICAL" | "HIGH" | "MEDIUM" | "LOW" | "INFO", "title": string, "description": string }
  ]
}
Be honest and specific. If the code is empty or nonsense, give low scores and say so.`,
      },
      { role: 'user', content: `Language: ${language}\n\nCode:\n${code}` },
    ];

    const raw = await callGroq(messages, { json: true });
    const result = cleanJSON(raw);

    // If the user is signed in, automatically save this review to their history
    const header = req.headers.authorization;
    if (header && header.startsWith('Bearer ')) {
      try {
        const payload = jwt.verify(header.split(' ')[1], JWT_SECRET);
        const history = getHistory();
        history.unshift({
          id: Date.now().toString(),
          user_id: payload.id,
          language,
          code,
          overall_score: result.overall_score,
          completeness_score: result.completeness_score,
          summary: result.summary,
          findings: result.findings,
          created_at: new Date().toISOString(),
        });
        saveHistory(history);
      } catch {
        // invalid/expired token — just skip saving, still return the analysis
      }
    }

    res.json(result);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Analysis failed: ' + err.message });
  }
});

/* ------------------------- FIX ------------------------- */

app.post('/api/fix', async (req, res) => {
  const { code, language } = req.body;
  if (!code || !code.trim()) return res.status(400).json({ error: 'No code provided.' });

  try {
    const messages = [
      {
        role: 'system',
        content:
          'You are an expert programmer. Fix all bugs, security issues, and style problems in the given code. Respond with ONLY the corrected code — no explanations, no markdown code fences, no commentary.',
      },
      { role: 'user', content: `Language: ${language}\n\nCode:\n${code}` },
    ];
    const fixed = await callGroq(messages);
    const cleaned = fixed.replace(/^```[\w]*\n?/, '').replace(/```\s*$/, '').trim();
    res.json({ fixed_code: cleaned });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Fix failed: ' + err.message });
  }
});

/* ------------------------- EXPLAIN ------------------------- */

app.post('/api/explain', async (req, res) => {
  const { code, language } = req.body;
  if (!code || !code.trim()) return res.status(400).json({ error: 'No code provided.' });

  try {
    const messages = [
      {
        role: 'system',
        content:
          'You are a patient teacher. Explain what the given code does, step by step, in clear plain language suitable for a student. Use short paragraphs and bullet points where helpful. Do not use markdown code fences.',
      },
      { role: 'user', content: `Language: ${language}\n\nCode:\n${code}` },
    ];
    const explanation = await callGroq(messages);
    res.json({ explanation });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Explain failed: ' + err.message });
  }
});

/* ------------------------- HISTORY ------------------------- */

app.get('/api/history', auth, (req, res) => {
  const history = getHistory().filter((h) => h.user_id === req.user.id);
  res.json({ history });
});

app.delete('/api/history/:id', auth, (req, res) => {
  let history = getHistory();
  history = history.filter((h) => !(h.id === req.params.id && h.user_id === req.user.id));
  saveHistory(history);
  res.json({ ok: true });
});

app.listen(PORT, () => {
  console.log(`\nAI Code Review Assistant running!\nOpen http://localhost:${PORT} in your browser\n`);
});
