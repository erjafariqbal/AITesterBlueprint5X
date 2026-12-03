// Builds the design walkthrough: 7 annotated screenshots and a clickable PDF.
//
// Usage (with the app running via `npm run dev`):
//   PLAYWRIGHT_MODULE=/path/to/node_modules/playwright node docs/design/source/build-walkthrough.cjs
//
// It uses a fresh browser profile and fictional demo data, so your own jobs are never touched.
const path = require('path')
const fs = require('fs')
const os = require('os')
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright')

const APP = process.env.APP_URL || 'http://localhost:5180'
const OUT = path.resolve(__dirname, '..')
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'jt-walkthrough-'))
const W = 1440
const H = 900

// ---------- Demo data (fictional companies) ----------
const pad = (n) => String(n).padStart(2, '0')
const key = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const ago = (days, hour = 11) => { const d = new Date(); d.setDate(d.getDate() - days); d.setHours(hour, 0, 0, 0); return d }
const iso = (days, hour) => ago(days, hour).toISOString()
// Days since this Monday, so a few applications always land in "This Week" and the response rate looks realistic.
const sinceMonday = (new Date().getDay() + 6) % 7

const resumes = [
  { id: 'r-qa', name: 'QA_Automation_Resume_v3', fileName: 'QA_Automation_Resume_v3.pdf', mimeType: 'application/pdf', size: 186000, driveFileId: 'demo-qa', webViewLink: 'https://drive.google.com/file/d/demo-qa/view', uploadedAt: iso(30) },
  { id: 'r-sdet', name: 'SDET_Playwright_Resume', fileName: 'SDET_Playwright_Resume.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', size: 98000, driveFileId: 'demo-sdet', webViewLink: 'https://drive.google.com/file/d/demo-sdet/view', uploadedAt: iso(21) },
  { id: 'r-lead', name: 'QA_Lead_Resume', fileName: 'QA_Lead_Resume.pdf', mimeType: 'application/pdf', size: 214000, driveFileId: 'demo-lead', webViewLink: 'https://drive.google.com/file/d/demo-lead/view', uploadedAt: iso(40) },
]

const job = (id, company, role, status, history, extra = {}) => ({
  id, company, role, status,
  url: `https://www.linkedin.com/jobs/view/${100000 + id.length * 997}`,
  dateApplied: key(ago(history[0][1])),
  statusHistory: history.map(([s, d]) => ({ status: s, at: iso(d) })),
  createdAt: ago(history[0][1]).getTime(),
  ...extra,
})
const followUp = (link, days, comments = []) => ({
  followUpLink: link,
  followUpLinkAddedAt: iso(days, 10),
  followUpLog: [...comments.map(([status, comment, d]) => ({ status, comment, at: iso(d, 15) })), { status: 'Link added', comment: 'Day count started', at: iso(days, 10) }],
})

const jobs = [
  job('j01', 'Northwind Labs', 'Senior QA Automation Engineer', 'wishlist', [['wishlist', 1]], { salary: '₹22-28 LPA', notes: 'Referral possible via college alumni group' }),
  job('j02', 'Bluefin Systems', 'SDET', 'wishlist', [['wishlist', 3]]),
  job('j03', 'Brightlane Media', 'QA Automation Engineer (Playwright)', 'applied', [['applied', 0]], { resumeId: 'r-sdet', salary: '₹18-24 LPA' }),
  job('j04', 'Quillstack', 'Test Automation Engineer', 'applied', [['applied', 2]], { resumeId: 'r-qa' }),
  job('j05', 'Tidewater Logistics', 'QA Engineer, API Testing', 'applied', [['applied', sinceMonday]], { resumeId: 'r-qa' }),
  job('j06', 'Kestrelcloud', 'SDET II', 'followup', [['applied', 8], ['followup', 1]], {
    resumeId: 'r-sdet', salary: '₹28-34 LPA',
    ...followUp('https://mail.google.com/mail/u/0/#inbox/demo-thread', 1, [['Follow-up sent', 'Sent a short follow-up to the recruiter with my GitHub link', 0], ['Email sent', 'Shared updated resume after the screening call', 1]]),
  }),
  job('j07', 'Orbitwell Health', 'QA Lead', 'followup', [['applied', 12], ['followup', 4]], {
    resumeId: 'r-lead', ...followUp('https://www.linkedin.com/messaging/thread/demo', 4, [['Waiting for reply', 'Hiring manager is travelling until Monday', 3]]),
  }),
  job('j08', 'Atlaso Retail', 'Automation Tester', 'followup', [['applied', 15], ['followup', 9]], {
    resumeId: 'r-qa', ...followUp('https://www.naukri.com/mnjuser/inbox/demo', 9, [['Call scheduled', 'HR call booked for Friday 11:00', 6]]),
  }),
  job('j09', 'Vertexa Mobility', 'Senior SDET', 'interview', [['applied', 10], ['interview', 2]], { resumeId: 'r-sdet', salary: '₹30-36 LPA' }),
  job('j10', 'Nimbusfin', 'Playwright Automation Engineer', 'interview', [['applied', sinceMonday], ['interview', 0]], { resumeId: 'r-qa' }),
  job('j11', 'Cedarline Analytics', 'QA Automation Engineer', 'offer', [['applied', 20], ['interview', 12], ['offer', 1]], { resumeId: 'r-qa', salary: '₹26 LPA' }),
  job('j12', 'Harborbot Robotics', 'Test Engineer', 'rejected', [['applied', 25], ['followup', 18], ['rejected', 3]], {
    resumeId: 'r-lead', ...followUp('https://mail.google.com/mail/u/0/#inbox/demo-2', 18, [['Closed', 'Follow-up closed automatically', 3]]),
  }),
  job('j13', 'Lumora Pay', 'QA Analyst', 'rejected', [['applied', 22], ['rejected', 6]], { resumeId: 'r-qa' }),
]

// ---------- Helpers ----------
// PNG for the docs folder, plus a JPEG copy that keeps the PDF small.
const jpg = (file) => path.join(TMP, file.replace(/\.png$/, '.jpg'))
const capture = async (pg, file) => {
  await pg.screenshot({ path: path.join(OUT, file) })
  await pg.screenshot({ path: jpg(file), type: 'jpeg', quality: 82 })
}
const box = async (locator) => {
  const b = await locator.first().boundingBox()
  if (!b) throw new Error(`No bounding box for ${locator}`)
  return b
}
const merge = (...boxes) => {
  const x = Math.min(...boxes.map((b) => b.x)); const y = Math.min(...boxes.map((b) => b.y))
  return { x, y, width: Math.max(...boxes.map((b) => b.x + b.width)) - x, height: Math.max(...boxes.map((b) => b.y + b.height)) - y }
}

async function main() {
  const browser = await chromium.launch()
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1.5, colorScheme: 'light', reducedMotion: 'reduce', locale: 'en-GB' })
  const page = await ctx.newPage()
  const screens = []
  const shot = async (file, meta, height = H) => {
    await page.mouse.move(W - 5, height - 5)
    await page.waitForTimeout(350)
    await capture(page, file)
    screens.push({ file, width: W, height, ...meta })
    console.log('saved', file)
  }

  // Load demo data through the app's own Import.
  const dataFile = path.join(TMP, 'demo.json')
  fs.writeFileSync(dataFile, JSON.stringify({ app: 'job-tracker', version: 2, exportedAt: new Date().toISOString(), jobs, resumes }))
  await page.goto(APP)
  await page.getByText('Drop jobs here').first().waitFor()
  await page.getByTestId('import-input').setInputFiles(dataFile)
  await page.getByRole('alertdialog').getByRole('button', { name: 'Import', exact: true }).click()
  await page.getByText('Cedarline Analytics').waitFor()
  await page.waitForTimeout(4500) // let the "Imported" toast fade

  const col = (id) => page.locator(`[data-column="${id}"]`)
  const card = (name) => page.getByTestId('job-card').filter({ hasText: name })

  // 01 Board, light
  await shot('01_Board_Light.png', {
    id: 'board', title: 'Board', subtitle: 'The home screen: a Kanban board of every application, with a summary of this week on top.',
    pins: [
      { box: await box(page.getByLabel('Search company or role')), label: 'Search', text: 'Find jobs by company or role. Press ⌘K (Ctrl K on Windows) to jump here.' },
      { box: await box(page.getByRole('radiogroup', { name: 'Sort cards by date' })), label: 'Sort', text: 'Newest or oldest first, by date applied.' },
      { box: await box(page.getByRole('button', { name: /Switch to/ })), label: 'Light / dark', text: 'Switches theme. Follows your system setting until you choose.', link: 'board-dark' },
      { box: merge(await box(page.getByRole('button', { name: 'Import' })), await box(page.getByRole('button', { name: 'Export' }))), label: 'Import / Export', text: 'Save all jobs and resumes as a JSON file, or restore one. Works offline.' },
      { box: await box(page.getByTestId('drive-status')), label: 'Google Drive status', text: 'Shows "Not connected", "Backing up…" or "Backed up 2m ago". Opens the Drive & Resumes panel.', link: 'drive' },
      { box: await box(page.getByRole('button', { name: 'Report', exact: true })), label: 'Report', text: 'Opens the Report page with filters, charts and PDF export.', link: 'report' },
      { box: await box(page.getByRole('button', { name: 'Add Job', exact: true })), label: 'Add Job', text: 'Opens the New Job form. Each column also has its own + button.', link: 'form' },
      { box: await box(page.getByRole('region', { name: 'Summary' })), label: 'Summary', text: 'Jobs that moved into each stage Today, This Week (Monday to Sunday) or This Month. Response rate = (Interviews + Offers) ÷ Applied.' },
      { box: await box(col('wishlist').locator('header')), label: 'Column', text: 'Six stages with a live count. Drag cards between columns; every move is saved with its date.' },
      { box: await box(card('Brightlane Media')), label: 'Job card', text: 'Company, role, resume used (opens in Drive), salary, days since applied and a LinkedIn button. Double-click to edit.' },
      { box: await box(card('Kestrelcloud').getByTestId('pending-badge')), label: 'Pending badge', text: 'Counts days since the follow-up link was added. Grey 0-2 days, amber 3-6, orange 1 week+, red 2 weeks+. Click to open the follow-up.', link: 'followup' },
    ],
  })

  // 03 Add job form
  await page.getByRole('button', { name: 'Add Job', exact: true }).click()
  const form = page.getByRole('dialog')
  await page.getByLabel('Company *').fill('Brightlane Media')
  await page.getByLabel('Role *').fill('QA Automation Engineer (Playwright)')
  await page.getByLabel('LinkedIn URL').fill('https://www.linkedin.com/jobs/view/4123456789')
  await page.getByLabel('Follow-up link').fill('https://mail.google.com/mail/u/0/#inbox/demo')
  await page.getByLabel('Resume used').selectOption('r-sdet')
  await page.getByLabel('Salary range').fill('₹18-24 LPA')
  await page.getByLabel('Notes').fill('Referred by the QA manager. Recruiter: Arjun (talent team).')
  await page.getByLabel('Notes').evaluate((el) => el.blur())
  await shot('03_Add_Job.png', {
    id: 'form', title: 'Add / Edit Job', subtitle: 'A glass form grouped like iOS Settings. On a tablet it slides up as a bottom sheet.',
    pins: [
      { box: merge(await box(form.getByRole('button', { name: 'Cancel' })), await box(form.getByRole('button', { name: 'Save' }))), label: 'Cancel / Save', text: 'Save checks required fields first. Escape or clicking outside closes without saving.', link: 'board' },
      { box: merge(await box(page.getByLabel('Company *')), await box(page.getByLabel('Role *'))), label: 'Required fields', text: 'Company and role must be filled in. Links must start with https://.' },
      { box: await box(page.getByLabel('Follow-up link').locator('..')), label: 'Follow-up link', text: 'Paste a Gmail, Naukri or LinkedIn conversation. The source is detected and the Pending count starts today.' },
      { box: await box(page.getByLabel('Resume used').locator('..')), label: 'Resume used', text: 'Pick an uploaded resume, or Upload a new PDF, DOC or DOCX (max 5 MB) to Google Drive.', link: 'drive' },
      { box: await box(form.getByRole('radiogroup', { name: 'Status' })), label: 'Status', text: 'Choose the column. Changing it here counts as a move in the status history.' },
      { box: await box(page.getByLabel('Notes')), label: 'Notes', text: 'Recruiter name, referral details or anything else worth remembering.' },
    ],
  })
  await form.getByRole('button', { name: 'Cancel' }).click()
  await form.waitFor({ state: 'detached' })

  // 04 Follow-up pop-up
  await card('Kestrelcloud').getByTestId('pending-badge').click()
  const fu = page.getByRole('dialog')
  await fu.getByRole('heading', { name: /Follow-up/ }).waitFor()
  await fu.getByLabel('Add a comment').fill('Recruiter replied: technical round next week')
  await fu.getByRole('radio', { name: 'In discussion' }).click()
  await page.getByLabel('Add a comment').evaluate((el) => el.blur())
  await shot('04_Follow_Up.png', {
    id: 'followup', title: 'Follow-up pop-up', subtitle: 'Opened from a Pending badge. Comments only, like Asana. No email is ever sent from the app.',
    pins: [
      { box: await box(fu.getByRole('heading', { name: /Follow-up/ })), label: 'Header', text: 'Company and role. Close with × or Escape.', link: 'board' },
      { box: await box(fu.getByRole('link', { name: /conversation/ })), label: 'Open conversation', text: 'Opens the real Gmail, Naukri or LinkedIn thread in a new tab.' },
      { box: await box(fu.getByTestId('pending-since')), label: 'Pending since', text: 'The date the link was added and its age. Adding comments does not restart the count.' },
      { box: await box(fu.getByRole('radiogroup', { name: 'Current status' })), label: 'Current status', text: 'Email sent, Follow-up sent, In discussion, Waiting for reply, Call scheduled or Other.' },
      { box: merge(await box(fu.getByLabel('Add a comment')), await box(fu.getByRole('button', { name: 'Add comment' }))), label: 'Add a comment', text: 'Saves the status and comment. The latest one also shows on the card.' },
      { box: await box(fu.getByTestId('activity')), label: 'Activity', text: 'Timeline, newest first. The first entry is "Link added · Day count started". Moving a job to Rejected closes the follow-up automatically.' },
    ],
  })
  await page.keyboard.press('Escape')
  await fu.waitFor({ state: 'detached' })

  // 05 Drive & Resumes panel
  await page.getByTestId('drive-status').click()
  const dp = page.getByRole('dialog')
  await dp.getByRole('heading', { name: /Google Drive/ }).waitFor()
  await shot('05_Drive_Resumes.png', {
    id: 'drive', title: 'Google Drive & Resumes', subtitle: 'Resumes live in your own Google Drive. The app can only see the files it created (drive.file scope).',
    pins: [
      { box: await box(dp.getByRole('region', { name: 'Connection' }).locator('div').filter({ hasText: 'Not connected' }).last()), label: 'Connection', text: 'Connect signs in with Google. Files go to My Drive / Job_Tracker_Resumes. The sign-in token is kept in memory only.' },
      { box: merge(await box(dp.getByRole('button', { name: 'Back up now' })), await box(dp.getByRole('button', { name: 'Restore from Drive' }))), label: 'Backup', text: 'Auto-backup saves job-tracker-data.json a few seconds after changes. Restore asks before overwriting newer local data.' },
      { box: await box(dp.getByRole('button', { name: 'Upload Resume' })), label: 'Upload Resume', text: 'PDF, DOC or DOCX up to 5 MB. The name comes from the file name and can be renamed.' },
      { box: await box(dp.locator('li').first().locator('p').last()), label: 'Resume details', text: 'Type, size, upload date and how many jobs use it.' },
      { box: await box(dp.locator('li').first().locator('div').last()), label: 'Open / Rename / Delete', text: 'Delete asks whether to remove it from the app only or from Google Drive too.' },
    ],
  })
  await page.keyboard.press('Escape')
  await dp.waitFor({ state: 'detached' })

  // 06 Report (tall viewport so the whole page fits in one image)
  await page.getByRole('button', { name: 'Report', exact: true }).click()
  await page.getByTestId('report-subtitle').waitFor()
  const reportHeight = await page.evaluate(() => Math.ceil(document.documentElement.scrollHeight))
  await page.setViewportSize({ width: W, height: reportHeight })
  await page.waitForTimeout(400)
  await shot('06_Report.png', {
    id: 'report', title: 'Report', subtitle: 'Filter your applications, compare resumes and export a PDF.',
    pins: [
      { box: await box(page.getByRole('button', { name: 'Back to Board' })), label: 'Back to Board', text: 'Returns to the Kanban board.', link: 'board' },
      { box: await box(page.getByTestId('report-subtitle')), label: 'Matches', text: 'The chosen range, its exact dates and how many jobs match.' },
      { box: await box(page.getByRole('button', { name: 'Export PDF' })), label: 'Export PDF', text: 'Downloads Job_Tracker_Report_<from>_<to>.pdf with the filters, summary, resume performance and job details.' },
      { box: await box(page.getByLabel('Date Range').locator('..')), label: 'Date Range', text: 'Today to Last Month, Last 30 Days (default) or a Custom Range. Weeks start on Monday.' },
      { box: await box(page.getByText('Status', { exact: true }).locator('..')), label: 'Status and Resume chips', text: 'Tap chips to include or exclude stages and resumes. Company and Role / Keyword search text.' },
      { box: merge(await box(page.getByRole('button', { name: 'Reset' })), await box(page.getByRole('button', { name: 'Apply Filters' }))), label: 'Apply / Reset', text: 'Changes take effect only when you press Apply Filters. Reset restores the defaults.' },
      { box: await box(page.getByTestId('summary-table')), label: 'Summary', text: 'Count and share of each stage, with a total.' },
      { box: await box(page.getByRole('list', { name: 'Jobs by stage' })), label: 'Jobs by Stage', text: 'One bar per stage in its status colour.' },
      { box: await box(page.getByRole('heading', { name: 'Resume Performance' }).locator('..')), label: 'Resume Performance', text: 'Applied, interviews, offers and interview rate for each resume.' },
      { box: await box(page.getByTestId('details-table').locator('thead')), label: 'Job Details', text: 'Click any column header to sort.' },
    ],
  }, reportHeight)
  await page.setViewportSize({ width: W, height: H })

  // 02 Board, dark, while dragging a card
  await page.getByRole('button', { name: 'Back to Board' }).click()
  await page.getByText('Cedarline Analytics').waitFor()
  await page.getByRole('button', { name: 'Switch to dark mode' }).click()
  await page.waitForTimeout(400)
  const dragged = card('Nimbusfin')
  const from = await box(dragged)
  const target = await box(col('offer'))
  await page.mouse.move(from.x + 30, from.y + 14)
  await page.mouse.down()
  await page.mouse.move(from.x + 50, from.y + 30, { steps: 4 })
  await page.mouse.move(target.x + target.width / 2 - 40, target.y + 330, { steps: 16 })
  await page.waitForTimeout(400)
  const overlay = await box(page.locator('.rotate-\\[2\\.5deg\\]'))
  await capture(page, '02_Board_Dark.png')
  screens.push({
    file: '02_Board_Dark.png', width: W, height: H, id: 'board-dark', title: 'Board, dark mode (dragging a card)',
    subtitle: 'Smoky graphite glass over a deep gradient. Shown mid-drag.',
    pins: [
      { box: overlay, label: 'Dragged card', text: 'The card lifts with a bigger shadow and a slight tilt while you drag it.' },
      { box: target, label: 'Drop target', text: 'The column under the pointer glows in its status colour. Dropping saves the move with today\'s date.' },
      { box: await box(page.getByRole('button', { name: /Switch to/ })), label: 'Light / dark', text: 'Back to light mode. The choice is remembered.', link: 'board' },
      { box: await box(page.getByRole('region', { name: 'Summary' }).getByRole('radiogroup')), label: 'Period', text: 'Today, This Week or This Month, with the exact date range beside the title.' },
    ],
  })
  console.log('saved 02_Board_Dark.png')
  await page.keyboard.press('Escape') // cancel the drag
  await page.mouse.up()
  await browser.close()

  // 07 Requirements
  const reqBrowser = await chromium.launch()
  const req = await reqBrowser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1.5 })
  await req.setContent(requirementsHtml())
  const reqHeight = await req.evaluate(() => Math.ceil(document.documentElement.scrollHeight))
  await req.setViewportSize({ width: W, height: reqHeight })
  await capture(req, '07_Requirements.png')
  screens.push({ file: '07_Requirements.png', width: W, height: reqHeight, id: 'requirements', title: 'Requirements & acceptance checklist', subtitle: 'What the app does, and how each requirement was checked.', pins: [] })
  console.log('saved 07_Requirements.png')

  // Walkthrough PDF
  const order = ['01_Board_Light.png', '02_Board_Dark.png', '03_Add_Job.png', '04_Follow_Up.png', '05_Drive_Resumes.png', '06_Report.png', '07_Requirements.png']
  const sorted = order.map((f) => screens.find((s) => s.file === f))
  sorted.forEach((s, i) => { s.n = i + 1 })
  const htmlFile = path.join(TMP, 'walkthrough.html')
  fs.writeFileSync(htmlFile, walkthroughHtml(sorted))
  await req.goto(`file://${htmlFile}`)
  await req.waitForLoadState('networkidle')
  await req.pdf({ path: path.join(OUT, 'Job_Tracker_Walkthrough.pdf'), format: 'A4', landscape: true, printBackground: true, margin: { top: 0, right: 0, bottom: 0, left: 0 } })
  console.log('saved Job_Tracker_Walkthrough.pdf')
  await reqBrowser.close()
  fs.rmSync(TMP, { recursive: true, force: true })
}

// ---------- 07 Requirements page ----------
function requirementsHtml() {
  const features = [
    ['Board', ['Six columns: Wishlist, Applied, Follow-up, Interview, Offer, Rejected', 'Drag and drop; every move saved in status history', 'Add, edit, delete (with confirmation), search, sort', 'Data stays in the browser (IndexedDB)']],
    ['Summary strip', ['Today / This Week / This Month; week starts Monday', 'Applied, Follow-ups, Interviews, Offers, Rejected, Response rate', 'View Report button']],
    ['Follow-up tracker', ['Gmail, Naukri or LinkedIn link with detected source chip', 'Pending badge: Today, 1 day … 1 week+, 2 weeks+, 1 month+', 'Pop-up with status chips, comments and activity timeline', 'Rejected closes the follow-up automatically']],
    ['Report', ['Date range, company, keyword, status, resume and salary filters', 'Summary table, jobs-by-stage bars, resume performance', 'Sortable job details; light PDF export']],
    ['Google Drive', ['Sign in with Google (drive.file scope only)', 'Upload, open, rename, delete resumes (PDF/DOC/DOCX ≤ 5 MB)', 'Auto-backup, Back up now, Restore from Drive']],
    ['Design', ['Liquid Glass surfaces over a live colour background', 'Light and dark mode, iOS controls, spring animations', 'Reduce motion respected; tablet bottom sheet and + button']],
  ]
  const V = ['Verified', 'ok']
  const G = ['Needs Google setup', 'wait']
  const checks = [
    ['Add, edit, delete and drag jobs; data still there after refresh', V],
    ['Every column move adds a status history entry', V],
    ['Summary counts for Today / This Week / This Month (week starts Monday)', V],
    ['Report filters, Apply and Reset; tables sort; Export PDF downloads', V],
    ['Gmail / Naukri / LinkedIn link shows the right chip; count starts at Today', V],
    ['Badge text and colour change at 3, 7 and 14 days', V],
    ['Badge opens the pop-up; Add comment updates timeline and card', V],
    ['Moving to Rejected removes the badge and shows the closed note', V],
    ['Connect Drive; upload, open, rename and delete a resume', G],
    ['Back up now and Restore from Drive; status shows last backup time', G],
    ['App works with Google Drive disconnected', V],
    ['Light and dark readable; animations stop with Reduce motion', V],
    ['Fixed local port (5180); no Client Secret anywhere in the code', V],
  ]
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    * { box-sizing: border-box }
    html { min-height: 100%; background: linear-gradient(135deg, #f4ecff 0%, #e6f0ff 40%, #e6faf4 70%, #fff0f6 100%) }
    body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", Inter, "Segoe UI", sans-serif; color: #0b1220; letter-spacing: -0.01em; padding: 48px 56px 56px }
    h1 { font-size: 34px; margin: 0 } .sub { color: #485266; margin: 6px 0 28px; font-size: 15px }
    .grid { display: grid; grid-template-columns: 1.1fr 1fr; gap: 24px }
    .panel { background: rgba(255,255,255,.62); border: 1px solid rgba(255,255,255,.7); border-radius: 24px; padding: 22px 24px; box-shadow: 0 10px 32px -12px rgba(36,40,92,.3) }
    h2 { font-size: 17px; margin: 0 0 14px } .features { display: grid; grid-template-columns: 1fr 1fr; gap: 14px }
    .f { background: rgba(255,255,255,.7); border-radius: 18px; padding: 14px 16px } .f h3 { margin: 0 0 6px; font-size: 14px }
    .f ul { margin: 0; padding-left: 18px; color: #3a4456; font-size: 12.5px; line-height: 1.5 }
    table { width: 100%; border-collapse: collapse; font-size: 13px } td { padding: 9px 4px; border-top: 1px solid rgba(15,23,42,.1); vertical-align: top }
    tr:first-child td { border-top: 0 } .chip { display: inline-block; white-space: nowrap; border-radius: 999px; padding: 3px 10px; font-size: 11.5px; font-weight: 600 }
    .ok { background: rgba(48,209,88,.18); color: #11652b } .wait { background: rgba(255,159,10,.2); color: #8a4b00 }
    .note { margin-top: 14px; font-size: 12px; color: #485266; line-height: 1.5 }
  </style></head><body>
    <h1>Requirements &amp; acceptance checklist</h1>
    <p class="sub">Job Tracker: a local-first Kanban board for job applications. Checked with an automated browser test (56 checks).</p>
    <div class="grid">
      <div class="panel"><h2>What the app does</h2><div class="features">${features.map(([t, items]) => `<div class="f"><h3>${t}</h3><ul>${items.map((i) => `<li>${i}</li>`).join('')}</ul></div>`).join('')}</div></div>
      <div class="panel"><h2>Acceptance checklist</h2><table>${checks.map(([t, [label, cls]]) => `<tr><td>${t}</td><td style="text-align:right"><span class="chip ${cls}">${label}</span></td></tr>`).join('')}</table>
        <p class="note"><b>Needs Google setup:</b> the Drive features are built and their file checks pass, but real sign-in only works once <code>http://localhost:5180</code> and the Vercel URL are added to the OAuth client's Authorized JavaScript origins.</p></div>
    </div>
  </body></html>`
}

// ---------- Walkthrough PDF ----------
function walkthroughHtml(screens) {
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
  const pct = (v, total) => `${((v / total) * 100).toFixed(3)}%`
  const img = (file) => `file://${jpg(file)}`
  const byId = Object.fromEntries(screens.map((s) => [s.id, s]))

  const cover = `
    <section class="page cover">
      <div class="cover-text">
        <p class="eyebrow">App walkthrough</p>
        <h1>Job Tracker</h1>
        <p class="lead">A local-first Kanban board for job applications, with follow-up tracking, reports and Google Drive resume storage.</p>
        <div class="how">
          <h2>How to use this walkthrough</h2>
          <p><span class="pin demo">1</span> Numbered pins point to each part of a screen. The notes beside the screen explain them.</p>
          <p><span class="hot demo"></span> Outlined areas are clickable, like a Figma prototype: they jump to the screen that button opens.</p>
          <p>Every page has links back to this index.</p>
        </div>
        <p class="meta">Local: http://localhost:5180 &nbsp;·&nbsp; Live: https://job-tracker-sable-sigma.vercel.app<br>Screens use fictional demo data.</p>
      </div>
      <ol class="index">${screens.map((s) => `<li><a href="#${s.id}"><img src="${img(s.file)}"><span><b>${s.n}. ${esc(s.title)}</b><br>${esc(s.subtitle)}</span></a></li>`).join('')}</ol>
    </section>`

  const pages = screens.map((s) => {
    const tall = s.height > s.width * 0.8
    const pins = s.pins.map((p, i) => {
      const b = p.box
      const area = p.link ? `<a class="hot" href="#${p.link}" style="left:${pct(b.x, s.width)};top:${pct(b.y, s.height)};width:${pct(b.width, s.width)};height:${pct(b.height, s.height)}"></a>` : ''
      return `${area}<span class="pin" style="left:${pct(b.x + b.width / 2, s.width)};top:${pct(b.y, s.height)}">${i + 1}</span>`
    }).join('')
    const notes = s.pins.map((p, i) => `<li><span class="pin static">${i + 1}</span><div><b>${esc(p.label)}</b>${p.link ? ` <a class="go" href="#${p.link}">→ ${esc(byId[p.link].title)}</a>` : ''}<br>${esc(p.text)}</div></li>`).join('')
    const prev = screens[s.n - 2]
    const next = screens[s.n]
    return `
    <section class="page" id="${s.id}">
      <header><div><p class="eyebrow">Screen ${s.n} of ${screens.length}</p><h2>${esc(s.title)}</h2><p class="sub">${esc(s.subtitle)}</p></div>
        <nav>${prev ? `<a href="#${prev.id}">← ${esc(prev.title)}</a>` : ''}<a href="#index">Index</a>${next ? `<a href="#${next.id}">${esc(next.title)} →</a>` : ''}</nav></header>
      <div class="body ${s.pins.length ? '' : 'full'} ${tall ? 'tall' : ''}">
        <div class="frame" style="aspect-ratio:${s.width}/${s.height}"><img src="${img(s.file)}">${pins}</div>
        ${s.pins.length ? `<ol class="notes">${notes}</ol>` : ''}
      </div>
    </section>`
  }).join('')

  return `<!doctype html><html><head><meta charset="utf-8"><title>Job Tracker Walkthrough</title><style>
    @page { size: A4 landscape; margin: 0 }
    * { box-sizing: border-box } html, body { margin: 0 }
    body { font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", Inter, "Segoe UI", sans-serif; color: #0b1220; letter-spacing: -0.01em; -webkit-print-color-adjust: exact; print-color-adjust: exact }
    a { color: #0a6cdf; text-decoration: none }
    .page { width: 297mm; height: 210mm; padding: 11mm 13mm; page-break-after: always; overflow: hidden; display: flex; flex-direction: column; background: #f6f7fb }
    .cover { flex-direction: row; gap: 10mm; background: linear-gradient(135deg, #f4ecff 0%, #e6f0ff 45%, #e6faf4 75%, #fff0f6 100%) }
    .cover-text { flex: 0 0 105mm; display: flex; flex-direction: column }
    .eyebrow { margin: 0; text-transform: uppercase; letter-spacing: .08em; font-size: 8.5pt; font-weight: 700; color: #0a6cdf }
    .cover h1 { font-size: 38pt; margin: 2mm 0 3mm; letter-spacing: -0.03em } .lead { font-size: 12pt; color: #3a4456; margin: 0 0 8mm; line-height: 1.45 }
    .how { background: rgba(255,255,255,.7); border-radius: 5mm; padding: 5mm 6mm; font-size: 10pt; line-height: 1.45 } .how h2 { font-size: 11pt; margin: 0 0 2mm }
    .how p { margin: 2mm 0; display: flex; gap: 3mm; align-items: flex-start } .meta { margin-top: auto; font-size: 8.5pt; color: #485266; line-height: 1.6 }
    .index { list-style: none; margin: 0; padding: 0; flex: 1; display: grid; grid-template-columns: 1fr 1fr; gap: 3.5mm; align-content: start }
    .index a { display: flex; gap: 3mm; align-items: center; background: rgba(255,255,255,.72); border-radius: 4mm; padding: 2.5mm; color: #0b1220; font-size: 8.5pt; line-height: 1.35 }
    .index img { width: 38mm; height: 23.75mm; object-fit: cover; object-position: top; border-radius: 2mm; border: .3mm solid #d5dae6; flex: none }
    .index span { color: #485266 } .index b { color: #0b1220; font-size: 9.5pt }
    header { display: flex; justify-content: space-between; align-items: flex-start; gap: 8mm; margin-bottom: 4mm }
    header h2 { margin: 1mm 0 0; font-size: 20pt; letter-spacing: -0.02em } .sub { margin: 1mm 0 0; font-size: 10pt; color: #485266 }
    nav { display: flex; gap: 2mm; flex: none } nav a { font-size: 8.5pt; font-weight: 600; background: #fff; border: 1px solid #dfe3ec; border-radius: 99px; padding: 1.5mm 3.5mm; white-space: nowrap }
    .body { flex: 1; min-height: 0; display: flex; gap: 6mm; align-items: flex-start }
    /* No box-shadows anywhere: Chrome stores them in the PDF as grey bitmaps. */
    .frame { position: relative; flex: 0 0 auto; width: 183mm; border-radius: 3mm; overflow: hidden; border: .3mm solid #cfd5e3 }
    .body.full .frame { width: 100%; max-height: 100% } .body.tall .frame { width: auto; height: 100% } .body.full.tall .frame { margin: 0 auto }
    .frame img { display: block; width: 100%; height: 100% }
    .pin { position: absolute; transform: translate(-50%, -55%); width: 5.6mm; height: 5.6mm; border-radius: 50%; background: #ff375f; color: #fff; font-size: 7.5pt; font-weight: 700;
      display: grid; place-items: center; border: .55mm solid #fff; z-index: 2 }
    .pin.static, .pin.demo { position: static; transform: none; flex: none } .hot.demo { display: inline-block; width: 9mm; height: 5mm; position: static; flex: none }
    .hot { position: absolute; border: .5mm solid #0a84ff; background: rgba(10,132,255,.12); border-radius: 1.5mm; z-index: 1 }
    .notes { list-style: none; margin: 0; padding: 0; flex: 1; min-width: 0; font-size: 8.6pt; line-height: 1.38; color: #3a4456 }
    .notes li { display: flex; gap: 2.5mm; margin-bottom: 2.6mm } .notes b { color: #0b1220 } .go { font-weight: 600; font-size: 8pt }
    .body.tall .notes { font-size: 9.2pt }
  </style></head><body><a id="index"></a>${cover}${pages}</body></html>`
}

main().catch((e) => { console.error(e); process.exit(1) })
