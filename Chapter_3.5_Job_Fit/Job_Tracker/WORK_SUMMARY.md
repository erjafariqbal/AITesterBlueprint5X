# Job Tracker: Work Summary

What was built and decided for the Job Tracker, from 3 Dec 2026.

## At a glance

| Item | Status | Where |
|---|---|---|
| Job Tracker app | Built, tested, deployed | this folder |
| Live site | Deployed | https://job-tracker-sable-sigma.vercel.app |
| Design walkthrough (screens + clickable PDF) | Done | [docs/design/](docs/design/) |
| Google Drive sign-in | Code done, needs Google Cloud setup | See [Open items](#open-items) |
| "In Progress" column | Requested, not started | See [Next](#next) |

---

## 1. The app

A local-first Kanban board for job applications. A first, simpler version was replaced by the full spec below.

### Features
- **Board:** six columns (Wishlist, Applied, Follow-up, Interview, Offer, Rejected), drag and drop, add, edit, delete with confirmation, search (⌘K), sort, light/dark mode, JSON export and import.
- **Status history:** every column move is saved with its date. Reports use these dates.
- **Summary strip:** Today / This Week / This Month (weeks start Monday) with Applied, Follow-ups, Interviews, Offers, Rejected and Response rate.
- **Follow-up tracker:** Gmail, Naukri or LinkedIn conversation link, a Pending badge that ages (grey, amber, orange, red), a pop-up with status chips, comments and an activity timeline. Moving to Rejected closes the follow-up automatically.
- **Report page:** date range, company, keyword, status, resume and salary filters; summary table, jobs-by-stage bars, resume performance, sortable job details; PDF export.
- **Google Drive:** sign in with the `drive.file` scope, upload, open, rename and delete resumes (PDF/DOC/DOCX up to 5 MB), auto-backup, Back up now, Restore from Drive.
- **Design:** Liquid Glass surfaces over a live colour background, iOS-style controls, spring animations, tablet bottom sheet and + button. "Reduce motion" is respected.

### Tech
React, Vite, Tailwind CSS, `idb` (IndexedDB), `@dnd-kit/core`, `framer-motion`, `lucide-react`, `react-router-dom`, `jspdf` + `jspdf-autotable`. No backend.

### Decisions that differ from the original prompt
| Prompt said | What was done | Why |
|---|---|---|
| Port 5173 | Port **5180** | Another local app already uses 5173 |
| Design files in `docs/design/` | Generated them from the app | The files did not exist |
| Rename resume | Renames in the app only, not in Drive | Simpler and safer |
| Drag by keyboard | Use Edit → Status instead | Keyboard drag conflicted with card buttons |

### Testing
An automated browser test ran **56 checks** and all passed: add, edit, delete, drag, persistence after refresh, status history, summary and report counts, PDF export, follow-up badge ages, comments, Rejected behaviour, file-type and size checks, light/dark mode, reduced motion and the tablet layout.

**Not tested:** real Google sign-in, upload, backup and restore. These need the Google Cloud step below.

---

## 2. Deployment (Vercel)

- **Project:** `job-tracker`
- **URL:** https://job-tracker-sable-sigma.vercel.app
- **Environment variable:** `VITE_GOOGLE_CLIENT_ID` set for production and preview.
- **`.vercelignore`** keeps `.env*`, `node_modules`, `dist` and `docs` out of the upload.
- **Not connected to GitHub**, so pushes do not redeploy. Redeploy by hand with `vercel deploy --prod` in this folder.

Local data (localhost:5180) and live data (Vercel) are separate, because browser storage belongs to each address. Move data with Export / Import or a Drive backup.

---

## 3. Design walkthrough

In [docs/design/](docs/design/):
- 7 annotated screens: `01_Board_Light.png` to `07_Requirements.png`
- **`Job_Tracker_Walkthrough.pdf`**: numbered callouts and clickable areas that jump between screens, like a Figma prototype
- `source/build-walkthrough.cjs` rebuilds everything from the running app using fictional demo data

---

## 4. Git

Branch: `fix-ci-playwright-framework` in `erjafariqbal/AITesterBlueprint5X` (public).

| Commit | Contents |
|---|---|
| `8ba2a42` | Job Tracker app |
| `f939c2b` | Design walkthrough (screens, PDF, generator) |

**Never committed:** `.env.local`, `.vercel/`, `node_modules`, `dist`.

---

## Open items

1. **Google Cloud (manual):** in the OAuth client's **Authorized JavaScript origins**, add `http://localhost:5180` and `https://job-tracker-sable-sigma.vercel.app`. Until then, Drive sign-in fails.
2. **Pull request:** this work sits on a branch named for a CI fix. Open a PR to bring it into `main`.
3. **Response rate** can show over 100%, because it compares this period's interviews and offers with this period's applications. Decide whether to keep, cap or change it.

## Next

**"In Progress" column (not started).** Requested changes:
- 7 columns: Wishlist, Applied, Follow-up, Interview, **In Progress** (Indigo `#5E5CE6`), Offer, Rejected; board scrolls sideways on smaller screens.
- New **round** field: HR Round, First Round, Technical 1, Technical 2, On Hold, Final Round. Defaults to HR Round; editable from a pill menu on the card and a dropdown in the form; On Hold shows a pause icon in grey.
- Status history entry on entering In Progress and on every round change.
- Summary: 7 tiles; Response rate counts jobs that reached Interview, In Progress or Offer.
- Report: 7 stages, a new "In Progress by Round" table (also in the PDF), round shown in Job Details.
- Old data, JSON exports and Drive backups must keep working; new ones include the round.
- Redeploy to Vercel after testing.

## Quick reference

```bash
npm install
npm run dev          # http://localhost:5180
vercel deploy --prod # deploy to Vercel
```
