require('dotenv').config({ path: require('path').join(__dirname, '../../../../.env') });
const express = require('express');
const axios = require('axios');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const XLSX = require('xlsx');

const app = express();
app.use(express.json({ limit: '10mb' }));
app.use(express.static(path.join(__dirname, 'public')));

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });
const SETTINGS_FILE = path.join(__dirname, 'settings.json');
const HISTORY_FILE = path.join(__dirname, 'history.json');

let cfg = {
  jiraUrl:    (process.env.JIRA_URL    || '').trim(),
  jiraEmail:  (process.env.JIRA_EMAIL  || '').trim(),
  jiraToken:  (process.env.JIRA_API_TOKEN || '').trim(),
  llmProvider: 'groq',
  groqKey:    (process.env.GROQ_API_KEY || '').trim(),
  groqModel:  'llama-3.3-70b-versatile',
  ollamaUrl:  'http://localhost:11434',
  ollamaModel: 'llama3',
};

if (fs.existsSync(SETTINGS_FILE)) {
  try { Object.assign(cfg, JSON.parse(fs.readFileSync(SETTINGS_FILE))); } catch {}
}

const readHistory = () => { try { return JSON.parse(fs.readFileSync(HISTORY_FILE, 'utf8')); } catch { return []; } };
const saveHistory = (item) => {
  const h = readHistory();
  h.unshift({ ...item, ts: new Date().toISOString() });
  if (h.length > 20) h.length = 20;
  try { fs.writeFileSync(HISTORY_FILE, JSON.stringify(h, null, 2)); } catch {}
};

const mask = v => v ? '***' : '';

app.get('/api/settings', (_req, res) => res.json({
  jiraUrl: cfg.jiraUrl, jiraEmail: cfg.jiraEmail, jiraToken: mask(cfg.jiraToken),
  llmProvider: cfg.llmProvider, groqKey: mask(cfg.groqKey),
  groqModel: cfg.groqModel, ollamaUrl: cfg.ollamaUrl, ollamaModel: cfg.ollamaModel,
}));

app.post('/api/settings', (req, res) => {
  const b = req.body;
  if (b.jiraUrl  !== undefined) cfg.jiraUrl  = b.jiraUrl;
  if (b.jiraEmail !== undefined) cfg.jiraEmail = b.jiraEmail;
  if (b.jiraToken && b.jiraToken !== '***') cfg.jiraToken = b.jiraToken;
  if (b.llmProvider !== undefined) cfg.llmProvider = b.llmProvider;
  if (b.groqKey && b.groqKey !== '***') cfg.groqKey = b.groqKey;
  if (b.groqModel !== undefined) cfg.groqModel = b.groqModel;
  if (b.ollamaUrl !== undefined) cfg.ollamaUrl = b.ollamaUrl;
  if (b.ollamaModel !== undefined) cfg.ollamaModel = b.ollamaModel;
  try { fs.writeFileSync(SETTINGS_FILE, JSON.stringify(cfg, null, 2)); } catch {}
  res.json({ ok: true });
});

app.post('/api/test-jira', async (_req, res) => {
  try {
    const r = await axios.get(`${cfg.jiraUrl.replace(/\/$/, '')}/rest/api/3/myself`,
      { auth: { username: cfg.jiraEmail, password: cfg.jiraToken } });
    res.json({ ok: true, msg: `Connected as ${r.data.displayName}` });
  } catch (e) {
    res.json({ ok: false, msg: e.response?.data?.message || e.message });
  }
});

app.post('/api/test-llm', async (_req, res) => {
  try {
    if (cfg.llmProvider === 'groq') {
      const r = await axios.post('https://api.groq.com/openai/v1/chat/completions',
        { model: cfg.groqModel, messages: [{ role: 'user', content: 'Reply: ok' }], max_tokens: 10 },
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

function extractNode(node) {
  if (!node) return '';
  if (typeof node === 'string') return node;
  if (node.type === 'text') return node.text || '';
  if (node.content) return node.content.map(extractNode).join(' ');
  return '';
}

async function callLLM(prompt) {
  if (cfg.llmProvider === 'groq') {
    const r = await axios.post('https://api.groq.com/openai/v1/chat/completions',
      { model: cfg.groqModel, messages: [{ role: 'user', content: prompt }], temperature: 0.1, max_tokens: 8000 },
      { headers: { Authorization: `Bearer ${cfg.groqKey}` } });
    return r.data.choices[0].message.content;
  } else {
    const r = await axios.post(`${cfg.ollamaUrl}/api/generate`,
      { model: cfg.ollamaModel, prompt, stream: false });
    return r.data.response;
  }
}

const TC_PROMPT = (input) => `You are a senior QA automation architect. Generate structured test cases as JSON.

RULES:
- TC ID format: TC_<MODULE>_001 (UI), TC_API_<MODULE>_001 (API). MODULE = UPPERCASE_NO_SPACES.
- Priority: P0, P1, P2, P3 only.
- Type: "Positive", "Negative", or "Edge" only.
- actualResult and status must be empty strings.
- Use only error messages from input; otherwise write "As per requirement" in expectedResult.
- API test cases ONLY if API details (endpoint/method/response) are explicitly in the input.
- Use dummy data only (e.g. test.user@example.com, Test@123).
- Cover Positive, Negative, Edge for every documented feature/acceptance criterion.

INPUT:
${input}

RESPOND WITH ONLY VALID JSON — no markdown fences, no text before or after:
{"featureKey":"FEATURE","featureTitle":"...","source":"...","summary":{"modules":[],"totalUI":0,"totalAPI":0,"byType":{"Positive":0,"Negative":0,"Edge":0},"byPriority":{"P0":0,"P1":0,"P2":0,"P3":0}},"traceability":[{"reqId":"AC-1","requirement":"...","tcIds":[],"covered":"✅"}],"uiTestCases":[{"tcId":"TC_MODULE_001","module":"MODULE","testScenario":"...","testCaseTitle":"...","preConditions":"...","testSteps":"1. ...\\n2. ...","testData":"...","expectedResult":"...","actualResult":"","status":"","priority":"P0","type":"Positive"}],"apiTestCases":"Not applicable — no API details provided.","assumptions":[{"id":1,"area":"...","finding":"⚠️ ...","question":"..."}],"humanReviewGate":{"assumed":"...","couldNotConfirm":"...","partialCoverage":"..."}}`;

app.post('/api/generate', upload.single('file'), async (req, res) => {
  let inputContent = '';
  let sourceName = '';

  if (req.file) {
    inputContent = req.file.buffer.toString('utf8');
    sourceName = `File: ${req.file.originalname}`;
  } else if (req.body.jiraId) {
    const jiraId = req.body.jiraId.trim().toUpperCase();
    if (!/^[A-Z]+-\d+$/.test(jiraId)) return res.status(400).json({ ok: false, msg: 'Invalid Jira issue ID format (e.g. QA-123)' });
    try {
      const r = await axios.get(`${cfg.jiraUrl.replace(/\/$/, '')}/rest/api/3/issue/${jiraId}`,
        { auth: { username: cfg.jiraEmail, password: cfg.jiraToken } });
      const f = r.data.fields;
      inputContent = [
        `Issue: ${r.data.key} — ${f.summary}`,
        `Type: ${f.issuetype?.name}`, `Priority: ${f.priority?.name}`, `Status: ${f.status?.name}`,
        `Description: ${extractNode(f.description) || 'None'}`,
        f.labels?.length ? `Labels: ${f.labels.join(', ')}` : '',
      ].filter(Boolean).join('\n');
      sourceName = `Jira: ${jiraId}`;
    } catch (e) {
      const code = e.response?.status;
      if (code === 404) return res.json({ ok: false, msg: `Issue "${jiraId}" not found in Jira` });
      if (code === 401) return res.json({ ok: false, msg: 'Jira auth failed — check credentials in Settings' });
      return res.json({ ok: false, msg: e.response?.data?.message || e.message });
    }
  } else if (req.body.text) {
    inputContent = req.body.text.trim();
    sourceName = 'Pasted text';
    if (!inputContent) return res.status(400).json({ ok: false, msg: 'No input provided' });
  } else {
    return res.status(400).json({ ok: false, msg: 'Provide a Jira issue ID, pasted text, or upload a file' });
  }

  try {
    const raw = await callLLM(TC_PROMPT(inputContent));
    const cleaned = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/m, '').trim();
    const data = JSON.parse(cleaned);
    data.source = data.source || sourceName;
    saveHistory({ featureKey: data.featureKey, featureTitle: data.featureTitle, source: data.source });
    res.json({ ok: true, data });
  } catch (e) {
    if (e instanceof SyntaxError) return res.json({ ok: false, msg: 'Failed to parse LLM response. Try again or simplify your input.' });
    res.json({ ok: false, msg: e.response?.data?.error?.message || e.message });
  }
});

app.get('/api/history', (_req, res) => res.json(readHistory()));

app.post('/api/export/excel', (req, res) => {
  const data = req.body;
  if (!data?.uiTestCases) return res.status(400).json({ ok: false, msg: 'No data' });

  const wb = XLSX.utils.book_new();
  const cols = ['TC ID','Module','Test Scenario','Test Case Title','Pre-conditions','Test Steps','Test Data','Expected Result','Actual Result','Status','Priority','Type'];

  const ws1 = XLSX.utils.aoa_to_sheet([
    ['Feature', data.featureTitle || ''], ['Source', data.source || ''], [''],
    ['Metric', 'Count'],
    ['Total UI', data.summary?.totalUI || 0], ['Total API', data.summary?.totalAPI || 0], [''],
    ['Positive', data.summary?.byType?.Positive || 0],
    ['Negative', data.summary?.byType?.Negative || 0],
    ['Edge', data.summary?.byType?.Edge || 0], [''],
    ['P0 (Critical)', data.summary?.byPriority?.P0 || 0],
    ['P1 (High)', data.summary?.byPriority?.P1 || 0],
    ['P2 (Medium)', data.summary?.byPriority?.P2 || 0],
    ['P3 (Low)', data.summary?.byPriority?.P3 || 0],
  ]);
  XLSX.utils.book_append_sheet(wb, ws1, 'Summary');

  const toRow = tc => [tc.tcId, tc.module, tc.testScenario, tc.testCaseTitle, tc.preConditions, tc.testSteps, tc.testData, tc.expectedResult, tc.actualResult || '', tc.status || '', tc.priority, tc.type];
  const colWidths = [18,14,28,30,25,35,22,30,15,12,10,10].map(w => ({ wch: w }));

  const ws2 = XLSX.utils.aoa_to_sheet([cols, ...(Array.isArray(data.uiTestCases) ? data.uiTestCases.map(toRow) : [])]);
  ws2['!cols'] = colWidths;
  if (ws2['A1']) { ws2['A1'].s = { font: { bold: true } }; }
  ws2['!autofilter'] = { ref: `A1:L${1 + (data.uiTestCases?.length || 0)}` };
  XLSX.utils.book_append_sheet(wb, ws2, 'UI Test Cases');

  const apiRows = Array.isArray(data.apiTestCases) ? data.apiTestCases.map(toRow) : [[ String(data.apiTestCases || 'Not applicable — no API details provided.') ]];
  const ws3 = XLSX.utils.aoa_to_sheet(Array.isArray(data.apiTestCases) ? [cols, ...apiRows] : apiRows);
  if (Array.isArray(data.apiTestCases)) { ws3['!cols'] = colWidths; ws3['!autofilter'] = { ref: `A1:L${1 + data.apiTestCases.length}` }; }
  XLSX.utils.book_append_sheet(wb, ws3, 'API Test Cases');

  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  const filename = `${(data.featureKey || 'TestCases').replace(/[^a-zA-Z0-9_-]/g, '_')}_TestCases.xlsx`;
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(buf);
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => console.log(`\n  Test Case Creator → http://localhost:${PORT}\n`));

module.exports = app;
