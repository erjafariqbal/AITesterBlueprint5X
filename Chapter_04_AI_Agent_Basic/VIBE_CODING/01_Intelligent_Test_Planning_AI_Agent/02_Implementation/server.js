require('dotenv').config({ path: require('path').join(__dirname, '../../../../.env') });
const express = require('express');
const axios = require('axios');
const path = require('path');
const fs = require('fs');

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const SETTINGS_FILE = process.env.VERCEL
  ? '/tmp/settings.json'
  : path.join(__dirname, 'settings.json');

let cfg = {
  jiraUrl:    (process.env.JIRA_URL    || '').trim(),
  jiraEmail:  (process.env.JIRA_EMAIL  || '').trim(),
  jiraToken:  (process.env.JIRA_API_TOKEN || '').trim(),
  llmProvider:'groq',
  groqKey:    (process.env.GROQ_API_KEY || '').trim(),
  ollamaUrl:  'http://localhost:11434',
  ollamaModel:'llama3',
};

if (fs.existsSync(SETTINGS_FILE)) {
  try { Object.assign(cfg, JSON.parse(fs.readFileSync(SETTINGS_FILE))); } catch {}
}

const mask = v => v ? '***' : '';

app.get('/api/settings', (_req, res) => res.json({
  jiraUrl: cfg.jiraUrl,
  jiraEmail: cfg.jiraEmail,
  jiraToken: mask(cfg.jiraToken),
  llmProvider: cfg.llmProvider,
  groqKey: mask(cfg.groqKey),
  ollamaUrl: cfg.ollamaUrl,
  ollamaModel: cfg.ollamaModel,
}));

app.post('/api/settings', (req, res) => {
  const b = req.body;
  if (b.jiraUrl  !== undefined) cfg.jiraUrl  = b.jiraUrl;
  if (b.jiraEmail!== undefined) cfg.jiraEmail= b.jiraEmail;
  if (b.jiraToken && b.jiraToken !== '***') cfg.jiraToken = b.jiraToken;
  if (b.llmProvider !== undefined) cfg.llmProvider = b.llmProvider;
  if (b.groqKey && b.groqKey !== '***') cfg.groqKey = b.groqKey;
  if (b.ollamaUrl   !== undefined) cfg.ollamaUrl   = b.ollamaUrl;
  if (b.ollamaModel !== undefined) cfg.ollamaModel  = b.ollamaModel;
  try { fs.writeFileSync(SETTINGS_FILE, JSON.stringify(cfg, null, 2)); } catch {}
  res.json({ ok: true });
});

app.post('/api/test-jira', async (_req, res) => {
  try {
    const r = await axios.get(`${cfg.jiraUrl.replace(/\/$/, '')}/rest/api/3/myself`, {
      auth: { username: cfg.jiraEmail, password: cfg.jiraToken },
    });
    res.json({ ok: true, msg: `Connected as ${r.data.displayName}` });
  } catch (e) {
    res.json({ ok: false, msg: e.response?.data?.message || e.message });
  }
});

app.post('/api/test-llm', async (_req, res) => {
  try {
    if (cfg.llmProvider === 'groq') {
      const r = await axios.post('https://api.groq.com/openai/v1/chat/completions',
        { model: 'openai/gpt-oss-120b', messages: [{ role: 'user', content: 'Reply: ok' }], max_tokens: 5 },
        { headers: { Authorization: `Bearer ${cfg.groqKey}` } });
      res.json({ ok: true, msg: `Groq OK — model: ${r.data.model}` });
    } else {
      const r = await axios.get(`${cfg.ollamaUrl}/api/tags`);
      res.json({ ok: true, msg: `Ollama OK — ${r.data.models?.length || 0} model(s)` });
    }
  } catch (e) {
    res.json({ ok: false, msg: e.response?.data?.error?.message || e.message });
  }
});

function extractText(node) {
  if (!node) return '';
  if (typeof node === 'string') return node;
  if (node.type === 'text') return node.text || '';
  if (node.content) return node.content.map(extractText).join(' ');
  return '';
}

const TEMPLATE = `# Test Plan — {{KEY}}: {{TITLE}}

> Status: **DRAFT — pending human review.** Not approved until a QA owner signs off.

## 1. Scope & Objectives
- **In scope:**
- **Out of scope:**
- **Objective:** what "tested" means for this ticket.

## 2. Gaps & Questions for the author
| # | Area | Finding (⚠️/❌) | Question to author |
|---|------|----------------|--------------------|
| 1 |      |                |                    |

## 3. Test Scenarios
| ID | Priority | Type (pos/neg/boundary) | Scenario | Maps to (AC / gap) |
|----|----------|-------------------------|----------|--------------------|
| TS-1 | P0 |                       |          |                    |

## 4. Test Data & Environment
- **Data:**
- **Environment / flags:**
- **Roles / permissions:**

## 5. Risks & Assumptions
- **Assumptions made:**
- **Risks:**

## 6. Entry / Exit criteria
- **Entry:**
- **Exit:**

## 7. Resource Allocation

## 8. Timelines, Sprint Details

---
## HUMAN REVIEW GATE
- **I assumed:** …
- **I could not confirm:** …
- **Open questions blocking sign-off:** …
- **Approve, or edit, before I write test cases / automation.**`;

app.post('/api/generate', async (req, res) => {
  const issueId = (req.body.issueId || '').trim();
  if (!issueId) return res.status(400).json({ ok: false, msg: 'Issue ID required' });

  let issue;
  try {
    const r = await axios.get(
      `${cfg.jiraUrl.replace(/\/$/, '')}/rest/api/3/issue/${issueId}`,
      { auth: { username: cfg.jiraEmail, password: cfg.jiraToken } }
    );
    issue = r.data;
  } catch (e) {
    const code = e.response?.status;
    if (code === 404) return res.json({ ok: false, msg: `Issue "${issueId}" not found` });
    if (code === 401) return res.json({ ok: false, msg: 'Jira auth failed — check credentials in Settings' });
    return res.json({ ok: false, msg: e.response?.data?.message || e.message });
  }

  const f = issue.fields;
  const jiraContent = [
    `Issue: ${issue.key} — ${f.summary}`,
    `Type: ${f.issuetype?.name}`,
    `Priority: ${f.priority?.name}`,
    `Status: ${f.status?.name}`,
    `Description: ${extractText(f.description) || 'None'}`,
    `Labels: ${f.labels?.join(', ') || 'None'}`,
    `Sprint: ${f.customfield_10020?.[0]?.name || 'Not specified'}`,
  ].join('\n');

  const template = TEMPLATE.replace('{{KEY}}', issue.key).replace('{{TITLE}}', f.summary);

  const prompt = `You are a senior QA engineer. Fill in every section of the test plan template below using ONLY the Jira issue provided.
If information is missing write exactly: "Insufficient information to determine."
Label proposed testing activities as proposals. Be concise.

JIRA ISSUE:
${jiraContent}

TEMPLATE (fill every section):
${template}`;

  try {
    let testPlan;
    if (cfg.llmProvider === 'groq') {
      const r = await axios.post('https://api.groq.com/openai/v1/chat/completions',
        { model: 'openai/gpt-oss-120b', messages: [{ role: 'user', content: prompt }], temperature: 0.1 },
        { headers: { Authorization: `Bearer ${cfg.groqKey}` } });
      testPlan = r.data.choices[0].message.content;
    } else {
      const r = await axios.post(`${cfg.ollamaUrl}/api/generate`,
        { model: cfg.ollamaModel, prompt, stream: false });
      testPlan = r.data.response;
    }
    res.json({ ok: true, testPlan, issueKey: issue.key, summary: f.summary });
  } catch (e) {
    res.json({ ok: false, msg: e.response?.data?.error?.message || e.message });
  }
});

if (!process.env.VERCEL) {
  const PORT = process.env.PORT || 3000;
  app.listen(PORT, () => console.log(`http://localhost:${PORT}`));
}

module.exports = app;
