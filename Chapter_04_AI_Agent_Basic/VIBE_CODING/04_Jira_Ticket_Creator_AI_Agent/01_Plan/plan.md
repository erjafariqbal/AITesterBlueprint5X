# Plan: Chat-to-Jira Ticket AI Agent

## 1. Goal

Build a chat-based AI agent for the QA team. A tester describes an issue or task in plain language, for example:

> "login button not working on safari when password has special chars, prod, blocks release"

The agent turns that into a well-formed Jira ticket (Bug / Story / Task) that follows the team's Jira format. The tester reviews it and edits it if needed. One click then creates the ticket in Jira and returns the ticket key and link.

**Success criteria**
- 90%+ of generated tickets need no edits, or only small ones, before creation
- Every ticket has all mandatory fields (summary, type, priority, steps, expected/actual, environment)
- The agent asks a follow-up question when key info is missing and does not invent details
- Nothing is created in Jira without the tester's confirmation

---

## 2. How it works (user flow)

```
QA types message in chat
        │
        ▼
[1] Classify intent ──► Bug / Story / Task / Question
        │
        ▼
[2] Extract fields ──► missing mandatory info?
        │                    │ yes
        │                    ▼
        │            Agent asks follow-up question(s) ──► QA answers ──┐
        │ no                                                           │
        ▼ ◄────────────────────────────────────────────────────────────┘
[3] Draft ticket in team's Jira format (JSON)
        │
        ▼
[4] Show preview card in chat  (Edit / Regenerate / Create)
        │ Create
        ▼
[5] Duplicate check (JQL search on summary keywords) ──► warn if similar exists
        │
        ▼
[6] POST to Jira REST API ──► return  PROJ-123 + link
```

---

## 3. Tech stack (reuse what already works in this repo)

The `01_Intelligent_Test_Planning_AI_Agent` already uses Express, axios, Jira REST and Groq/Ollama, so reuse that stack:

| Layer | Choice | Why |
|---|---|---|
| Backend | Node.js + Express (`server.js`) | Same as agents 01 and 03 |
| LLM | Groq (cloud) or Ollama (local), switchable in Settings | Already wired up. Use JSON mode for structured output |
| Jira | Jira Cloud REST API v3 (`/rest/api/3/issue`) | Official API. Description must be in ADF format |
| Frontend | Plain HTML/CSS/JS chat UI in `public/` | No build step, same as before |
| Hosting | Vercel (`vercel.json`), or an internal server/Docker | So the team can use it through a shared URL |
| Config | `.env` (JIRA_URL, JIRA_EMAIL, JIRA_API_TOKEN, GROQ_API_KEY, JIRA_PROJECT_KEY) | Same pattern as before |

---

## 4. Define the "proper Jira format" first (most important step)

The agent can only follow a format that is written down. Create `01_Plan/Jira_Ticket_Templates.md` and agree on it with the QA lead before writing code.

### 4.1 Bug template
| Field | Rule |
|---|---|
| Summary | `[Module] Short problem statement`, max 100 chars, e.g. `[Login] Safari login fails when password contains special characters` |
| Issue Type | Bug |
| Priority | Highest / High / Medium / Low, inferred from words like "blocker", "crash", "prod", "cosmetic" |
| Severity (custom field) | Critical / Major / Minor / Trivial |
| Environment | QA / Staging / Prod + Browser/OS/Device + Build version |
| Description | Sections below |
| Labels | e.g. `qa-reported`, module name, `regression` if applicable |
| Components | Mapped from the module name |
| Affects Version | If mentioned |

**Description sections:**
```
*Pre-conditions*
*Steps to Reproduce*  (numbered)
*Expected Result*
*Actual Result*
*Test Data*
*Attachments / Logs*  (placeholder if not provided)
*Additional Notes*
```

### 4.2 Story template
- Summary: `As a <role>, I want <goal> so that <benefit>`
- Description: Background, Acceptance Criteria (Given/When/Then), Out of Scope, Dependencies

### 4.3 Task template (e.g. test automation or test data work)
- Summary: verb first, e.g. `Automate checkout regression suite`
- Description: Objective, Scope, Checklist, Definition of Done

> **Action:** Export 3–5 real "good" tickets from your Jira and use them as few-shot examples in the prompt. This improves output quality more than anything else.

---

## 5. Prompt design (RICE-POT, same as in Chapter 2)

Store the prompt in `02_Implementation/prompts/ticket_prompt.md`:

- **R**ole: Senior QA Engineer who writes Jira tickets for team `<PROJECT>`
- **I**nstructions: Convert the user's message into a ticket that follows the template. Never invent steps, versions or environments. If a mandatory field is missing, return `needs_clarification` with questions
- **C**ontext: Project key, list of components/modules, allowed priorities, label conventions
- **E**xamples: 3–5 real tickets (few-shot)
- **P**arameters: Temperature 0.2, JSON output only
- **O**utput: The JSON schema below
- **T**one: Concise, factual, no blame

### Output JSON schema
```json
{
  "status": "ready | needs_clarification",
  "questions": ["Which environment did this happen in?"],
  "ticket": {
    "issueType": "Bug",
    "summary": "[Login] Safari login fails when password contains special characters",
    "priority": "High",
    "severity": "Major",
    "components": ["Authentication"],
    "labels": ["qa-reported", "login"],
    "environment": "Prod | Safari 18 | macOS 15",
    "description": {
      "preconditions": "...",
      "steps": ["...", "..."],
      "expected": "...",
      "actual": "...",
      "testData": "...",
      "notes": "..."
    }
  }
}
```

Validate the LLM response against this schema on the backend (e.g. with `zod` or `ajv`). If it is invalid, retry once with the error message added to the prompt.

---

## 6. Backend API design

| Endpoint | Purpose |
|---|---|
| `POST /api/chat` | Body: `{ sessionId, message }`. Keeps the conversation history and returns either clarifying questions or a ticket draft |
| `POST /api/ticket/preview` | Converts the draft JSON into a preview (Markdown/HTML) |
| `POST /api/ticket/duplicates` | JQL `project = X AND summary ~ "keywords" AND statusCategory != Done` and returns the top 5 |
| `POST /api/ticket/create` | Maps JSON to the Jira payload (ADF description) and POSTs to `/rest/api/3/issue` |
| `GET /api/jira/meta` | `GET /rest/api/3/issue/createmeta?projectKeys=X&expand=projects.issuetypes.fields`, which gives valid issue types, priorities, components and custom field IDs |
| `GET/POST /api/settings` | Same pattern as agent 01 |

**Key implementation notes**
- **ADF:** Jira Cloud v3 needs the description in Atlassian Document Format. Write a helper `toADF(description)` that builds headings, paragraphs and ordered lists
- **Custom fields** (Severity, etc.) have IDs like `customfield_10045`. Read them from `createmeta` and do not hard-code them
- **Reporter:** If the team shares one API token, add `Reported by: <QA name>` to the description. Better: let each tester enter their own Jira email and token in Settings, so tickets show the real reporter
- **Attachments (phase 2):** `POST /rest/api/3/issue/{key}/attachments` with header `X-Atlassian-Token: no-check`

---

## 7. Frontend (chat UI)

`public/index.html` + `app.js` + `style.css`:
- Chat window (user and agent bubbles)
- Ticket preview card with editable fields: Summary, Type, Priority, Steps, etc.
- Buttons: **Create in Jira**, **Regenerate**, **Discard**
- Duplicate warning banner with links to similar tickets
- Success message: `✅ Created PROJ-123` (clickable)
- Settings panel: Jira URL, email, token, project key, LLM provider
- Optional: file upload for screenshots (phase 2)

Put mockups in `00_Design/`, like agent 03.

---

## 8. Folder structure

```
04_Jira_Ticket_Creator_AI_Agent/
├── 00_Design/                 # UI mockups
├── 01_Plan/
│   ├── plan.md                # this file
│   └── Jira_Ticket_Templates.md
└── 02_Implementation/
    ├── server.js
    ├── lib/
    │   ├── llm.js             # Groq / Ollama client
    │   ├── jira.js            # create, search, createmeta, attachments
    │   ├── adf.js             # JSON → ADF converter
    │   └── schema.js          # output validation
    ├── prompts/ticket_prompt.md
    ├── public/ (index.html, app.js, style.css)
    ├── package.json
    ├── vercel.json
    └── .vercelignore
```

---

## 9. Implementation phases

| Phase | Deliverable | Est. |
|---|---|---|
| **0. Prep** | Agree Jira templates with QA lead, collect 5 sample tickets, create a Jira API token, find custom field IDs | 0.5 day |
| **1. MVP** | Single message → Bug ticket JSON → preview → create in Jira | 1–2 days |
| **2. Conversation** | Multi-turn chat with clarifying questions, plus Story/Task types | 1 day |
| **3. Quality** | Schema validation and retry, duplicate check, editable preview, `createmeta` driven fields | 1 day |
| **4. Team rollout** | Deploy to Vercel/internal server, per-user credentials, short user guide | 0.5 day |
| **5. Enhancements** | Screenshot upload, link to parent Epic/Story, Slack/Teams bot, bulk ticket creation from a test run | later |

---

## 10. Testing the agent

- **Prompt eval set:** 20–30 sample chat inputs (vague, detailed, mixed languages, multiple bugs in one message) with expected ticket outputs. Re-run after every prompt change
- **Checks:** Mandatory fields present, summary format matches the regex, no invented data, correct issue type
- **API tests:** Use a **sandbox Jira project** (e.g. `QATEST`) during development, never the real project
- **E2E:** Playwright test for chat → preview → create (fits the existing Playwright work in this repo)

---

## 11. Security and team sharing

- Never commit `.env` or tokens. Keep them in Vercel environment variables
- Mask tokens in `GET /api/settings` (already done in agent 01)
- If the app is on a public URL, add basic auth or SSO so outsiders cannot create tickets
- Use a Jira account or token limited to the QA project(s)
- Log created ticket keys (not message contents) for auditing
- Data privacy: a cloud LLM (Groq) receives ticket text. If bugs contain customer data, use Ollama (local)

---

## 12. Alternative approaches (if you don't want a custom app)

| Option | Effort | Notes |
|---|---|---|
| **Custom app (this plan)** | Medium | Full control. Fits the course's Vibe Coding chapter |
| **n8n workflow** (Chapter 5) | Low | Chat Trigger → AI Agent node → Jira node. Quick to build and share with the team |
| **Claude/ChatGPT + Atlassian MCP connector** | Very low | Testers chat in Claude with the Jira connector and a saved project prompt. No hosting, but less control over format |
| **Slack/Teams bot** | Medium | Best adoption, since testers already work there. Can be added later on top of the same backend |

**Recommendation:** Build the custom Express app (phases 1–4) for learning and control. If the team needs something quickly, prototype the same prompt in n8n first to check the template.

---

## 13. Next steps

1. Fill in `Jira_Ticket_Templates.md` with your team's real fields and conventions
2. Collect 5 example tickets and the custom field IDs (`createmeta`)
3. Create a sandbox Jira project and an API token
4. Start Phase 1 (MVP)
