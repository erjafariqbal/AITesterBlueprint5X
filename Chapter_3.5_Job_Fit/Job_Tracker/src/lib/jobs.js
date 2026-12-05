import { daysBetween, isKey, keyOf, noonOf, todayKey } from './dates'

export const STATUSES = [
  { id: 'wishlist', title: 'Wishlist', color: '#BF5AF2' },
  { id: 'applied', title: 'Applied', color: '#0A84FF' },
  { id: 'followup', title: 'Follow-up', color: '#FF9F0A' },
  { id: 'interview', title: 'Interview', color: '#64D2FF' },
  { id: 'inprogress', title: 'In Progress', color: '#5E5CE6' },
  { id: 'offer', title: 'Offer', color: '#30D158' },
  { id: 'rejected', title: 'Rejected', color: '#FF453A' },
]
export const STATUS = Object.fromEntries(STATUSES.map((s) => [s.id, s]))
const APPLIED_STAGES = ['applied', 'followup', 'interview', 'inprogress', 'offer', 'rejected']
// Stages that count as a response from the employer.
export const RESPONDED_STAGES = ['interview', 'inprogress', 'offer']

export const ROUNDS = ['HR Round', 'First Round', 'Technical 1', 'Technical 2', 'On Hold', 'Final Round']
export const DEFAULT_ROUND = 'HR Round'
export const statusLabel = (job) => (job.status === 'inprogress' && job.round ? `In Progress · ${job.round}` : STATUS[job.status].title)

export const FOLLOW_UP_STATUSES = ['Email sent', 'Follow-up sent', 'In discussion', 'Waiting for reply', 'Call scheduled', 'Other']

// Only http(s) links are kept, so imported data cannot smuggle in a javascript: URL.
export function safeUrl(value) {
  try {
    const url = new URL(String(value).trim())
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : ''
  } catch {
    return ''
  }
}

export function detectSource(link) {
  const url = safeUrl(link)
  if (!url) return null
  const host = new URL(url).hostname.replace(/^www\./, '')
  const is = (domain) => host === domain || host.endsWith(`.${domain}`)
  if (host === 'mail.google.com') return 'Gmail'
  if (is('naukri.com')) return 'Naukri'
  if (is('linkedin.com')) return 'LinkedIn'
  return 'Link'
}

// Pending badge: counted from the day the follow-up link was added. Rejected jobs have none.
export function pendingInfo(job) {
  if (!job.followUpLink || !job.followUpLinkAddedAt || job.status === 'rejected') return null
  const days = Math.max(0, daysBetween(keyOf(job.followUpLinkAddedAt), todayKey()))
  const label = days === 0 ? 'Today'
    : days === 1 ? '1 day'
    : days < 7 ? `${days} days`
    : days < 14 ? '1 week+'
    : days < 30 ? '2 weeks+'
    : '1 month+'
  const tone = days <= 2 ? 'grey' : days <= 6 ? 'amber' : days <= 13 ? 'orange' : 'red'
  return { days, label, tone }
}

export const newestFirst = (log) => [...log].sort((a, b) => b.at.localeCompare(a.at))
export const reachedStages = (job) => new Set([...job.statusHistory.map((h) => h.status), job.status])
export const hasApplied = (job) => APPLIED_STAGES.some((s) => reachedStages(job).has(s))

export const newDraft = (status = 'applied') => ({
  company: '', role: '', url: '', followUpLink: '', resumeId: '', dateApplied: todayKey(),
  salary: '', notes: '', status, round: '', statusHistory: [], followUpLog: [],
})

// Applies the history and follow-up rules when a job is created, edited or moved.
export function finalizeJob(prev, draft, now = new Date()) {
  const at = now.toISOString()
  const job = { ...draft, updatedAt: now.getTime() }
  // A job entering In Progress without a round starts at HR Round. The round is kept after it leaves.
  if (job.status === 'inprogress' && !ROUNDS.includes(job.round)) job.round = DEFAULT_ROUND
  const entry = (status) => (status === 'inprogress' ? { status, round: job.round, at } : { status, at })

  if (!prev) {
    job.id = crypto.randomUUID()
    job.createdAt = now.getTime()
    job.followUpLog = []
    job.statusHistory = []
    if (job.status !== 'wishlist') {
      // A backdated application counts on the day it was applied, not the day it was entered.
      job.statusHistory.push({ status: 'applied', at: job.dateApplied < todayKey() ? noonOf(job.dateApplied) : at })
    }
    if (job.status !== 'applied') job.statusHistory.push(entry(job.status))
  } else {
    job.statusHistory = prev.statusHistory
    job.followUpLog = prev.followUpLog
    if (prev.status !== job.status) {
      job.statusHistory = [...prev.statusHistory, entry(job.status)]
      // Leaving Wishlist means applying now, unless the date was changed by hand.
      if (prev.status === 'wishlist' && job.dateApplied === prev.dateApplied && job.dateApplied < todayKey()) {
        job.dateApplied = todayKey()
      }
    } else if (job.status === 'inprogress' && prev.round !== job.round) {
      job.statusHistory = [...prev.statusHistory, entry('inprogress')]
    }
  }

  const prevLink = prev?.followUpLink || ''
  if (!job.followUpLink) {
    job.followUpLinkAddedAt = ''
  } else if (!prevLink) {
    job.followUpLinkAddedAt = at
    job.followUpLog = [{ status: 'Link added', comment: 'Day count started', at }, ...job.followUpLog]
  } else {
    job.followUpLinkAddedAt = prev.followUpLinkAddedAt || at
  }

  if (job.status === 'rejected' && prev?.status !== 'rejected' && job.followUpLink) {
    job.followUpLog = [{ status: 'Closed', comment: 'Follow-up closed automatically', at }, ...job.followUpLog]
  }
  return job
}

const text = (v) => (typeof v === 'string' ? v.trim() : '')
const isIso = (v) => typeof v === 'string' && !Number.isNaN(Date.parse(v))

// Cleans one job from storage, an import file or a Drive backup. Returns null when it is unusable.
export function normalizeJob(raw) {
  const company = text(raw?.company)
  const role = text(raw?.role)
  if (!company || !role) return null
  const status = STATUS[raw.status] ? raw.status : 'wishlist'
  const createdAt = Number(raw.createdAt) || Date.now()
  let statusHistory = Array.isArray(raw.statusHistory)
    ? raw.statusHistory.filter((h) => STATUS[h?.status] && isIso(h.at)).map((h) => ({ status: h.status, ...(ROUNDS.includes(h.round) ? { round: h.round } : {}), at: h.at }))
    : []
  if (!statusHistory.length) statusHistory = [{ status, at: new Date(createdAt).toISOString() }]
  const followUpLink = safeUrl(text(raw.followUpLink))
  return {
    id: text(raw.id) || crypto.randomUUID(),
    company,
    role,
    url: safeUrl(text(raw.url)),
    resumeId: text(raw.resumeId),
    dateApplied: isKey(raw.dateApplied) ? raw.dateApplied : keyOf(createdAt),
    salary: text(raw.salary),
    notes: text(raw.notes),
    status,
    round: ROUNDS.includes(raw.round) ? raw.round : status === 'inprogress' ? DEFAULT_ROUND : '',
    statusHistory,
    followUpLink,
    followUpLinkAddedAt: followUpLink ? (isIso(raw.followUpLinkAddedAt) ? raw.followUpLinkAddedAt : new Date().toISOString()) : '',
    followUpLog: Array.isArray(raw.followUpLog)
      ? raw.followUpLog.filter((e) => e && isIso(e.at)).map((e) => ({ status: text(e.status) || 'Other', comment: text(e.comment), at: e.at }))
      : [],
    createdAt,
    updatedAt: Number(raw.updatedAt) || createdAt,
  }
}

export function normalizeResume(raw) {
  const id = text(raw?.id)
  const name = text(raw?.name)
  if (!id || !name) return null
  return {
    id,
    name,
    fileName: text(raw.fileName) || name,
    mimeType: text(raw.mimeType),
    size: Number(raw.size) || 0,
    driveFileId: text(raw.driveFileId),
    webViewLink: safeUrl(text(raw.webViewLink)),
    uploadedAt: isIso(raw.uploadedAt) ? raw.uploadedAt : new Date().toISOString(),
  }
}

export const makeBackup = (jobs, resumes, exportedAt) => ({ app: 'job-tracker', version: 2, exportedAt, jobs, resumes })

// Accepts this app's backup format, or a plain list of jobs.
export function parseBackup(raw) {
  const jobsIn = Array.isArray(raw) ? raw : Array.isArray(raw?.jobs) ? raw.jobs : null
  if (!jobsIn) throw new Error('This is not a Job Tracker backup file.')
  const resumesIn = Array.isArray(raw?.resumes) ? raw.resumes : []
  const jobs = jobsIn.map(normalizeJob).filter(Boolean)
  const resumes = resumesIn.map(normalizeResume).filter(Boolean)
  return { jobs, resumes, skipped: jobsIn.length - jobs.length + resumesIn.length - resumes.length }
}

export const fileSize = (bytes) => (bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`)
export const fileType = (name) => (name.split('.').pop() || '').toUpperCase()
