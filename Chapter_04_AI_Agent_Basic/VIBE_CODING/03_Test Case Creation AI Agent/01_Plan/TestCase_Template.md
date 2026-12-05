# Test Cases — <JIRA-KEY / Feature>: <title>

> Status: **DRAFT — pending human review.** Not approved until a QA owner signs off.
> Source: <PRD / User Story / Test Plan / Screenshots> — <link or file name>

## 1. Coverage Summary
- **Modules covered:**
- **Total test cases:** UI: <n> | API: <n>
- **By Type:** Positive: <n> | Negative: <n> | Edge: <n>
- **By Priority:** P0: <n> | P1: <n> | P2: <n> | P3: <n>
- **Test design techniques used:** Equivalence Class Partition / Boundary Value Analysis / Error Guessing

## 2. Requirement Traceability
| Req / AC ID | Requirement (from input) | Mapped TC IDs | Covered (✅/⚠️/❌) |
|-------------|--------------------------|---------------|-------------------|
| AC-1 |  |  |  |

## 3. UI Test Cases
| TC ID | Module | Test Scenario | Test Case Title | Pre-conditions | Test Steps | Test Data | Expected Result | Actual Result | Status | Priority | Type |
|-------|--------|---------------|-----------------|----------------|------------|-----------|-----------------|---------------|--------|----------|------|
| TC_<MODULE>_001 |  |  |  |  | 1. … 2. … 3. … |  |  |  |  | P0 | Positive |
| TC_<MODULE>_002 |  |  |  |  | 1. … 2. … 3. … |  |  |  |  | P1 | Negative |
| TC_<MODULE>_003 |  |  |  |  | 1. … 2. … 3. … |  |  |  |  | P2 | Edge |

## 4. API Test Cases
> Create only when API details are given in the input. Otherwise write: "Not applicable — no API details provided."

| TC ID | Module | Test Scenario | Test Case Title | Pre-conditions | Test Steps | Test Data | Expected Result | Actual Result | Status | Priority | Type |
|-------|--------|---------------|-----------------|----------------|------------|-----------|-----------------|---------------|--------|----------|------|
| TC_API_<MODULE>_001 |  |  |  |  | 1. Send <METHOD> request to <endpoint> 2. Check response |  | Status code <code>, <response check> |  |  | P0 | Positive |
| TC_API_<MODULE>_002 |  |  |  |  | 1. Send <METHOD> request to <endpoint> 2. Check response |  | Error status code and error message as per API documentation |  |  | P1 | Negative |

## 5. Test Data
| Data Set | Field | Value (dummy only) | Used in TC IDs |
|----------|-------|--------------------|----------------|
| Valid user | Email | test.user@example.com |  |

## 6. Assumptions & Gaps
| # | Area | Finding (⚠️/❌) | Question to author |
|---|------|----------------|--------------------|
| 1 |  |  |  |

---
## Conventions (do not change)
- **TC ID format:** TC_<MODULE>_001 (UI), TC_API_<MODULE>_001 (API)
- **Priority:** P0 (Critical), P1 (High), P2 (Medium), P3 (Low)
- **Type:** Positive / Negative / Edge
- **Actual Result & Status:** left blank — filled during execution
- **Expected Result:** use only messages/text from the input; otherwise write "As per requirement"
- **Test Data:** dummy data only — no real passwords, tokens or customer data

## Output Files
- **Excel (.xlsx):** Sheets — `Summary` (count by Module, Type, Priority), `UI Test Cases`, `API Test Cases`; header row bold with filters enabled
- **PDF:** same content as the Excel file

---
## HUMAN REVIEW GATE
- **I assumed:** …
- **I could not confirm:** …
- **Requirements with no / partial coverage:** …
- **Approve, or edit, before I create automation scripts.**