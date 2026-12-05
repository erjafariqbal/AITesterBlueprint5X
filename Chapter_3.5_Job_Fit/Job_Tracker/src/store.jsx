import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import * as db from './lib/db'
import * as drive from './lib/drive'
import { fmtDateTime, todayKey } from './lib/dates'
import { ROUNDS, finalizeJob, makeBackup, normalizeJob, normalizeResume, parseBackup } from './lib/jobs'
import { useUi } from './ui'

const DataContext = createContext(null)
export const useData = () => useContext(DataContext)

const RESUME_TYPES = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
}
const MAX_RESUME_BYTES = 5 * 1024 * 1024
const BACKUP_DELAY_MS = 4000

function download(name, text) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}

export function DataProvider({ children }) {
  const { toast, ask } = useUi()
  const [jobs, setJobs] = useState([])
  const [resumes, setResumes] = useState([])
  const [settings, setSettings] = useState({})
  const [ready, setReady] = useState(false)
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'))
  const [driveState, setDriveState] = useState({ connected: false, connecting: false, backingUp: false, failed: false })
  const [changeCount, setChangeCount] = useState(0)

  // Latest values for async work that outlives a render.
  const latest = useRef({ jobs, resumes, settings })
  latest.current.jobs = jobs
  latest.current.resumes = resumes

  useEffect(() => {
    db.loadAll()
      .then((data) => {
        setJobs(data.jobs.map(normalizeJob).filter(Boolean))
        setResumes(data.resumes.map(normalizeResume).filter(Boolean))
        latest.current.settings = data.settings
        setSettings(data.settings)
      })
      .catch((e) => toast(`Could not open saved data: ${e.message}`, 'error'))
      .finally(() => setReady(true))
    drive.preload().catch(() => {})
  }, [toast])

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
    document.documentElement.style.colorScheme = dark ? 'dark' : 'light'
  }, [dark])

  const toggleTheme = () => {
    const value = dark ? 'light' : 'dark'
    setDark(!dark)
    try { localStorage.setItem('jt-theme', value) } catch { /* storage unavailable */ }
    db.setSetting('theme', value).catch(() => {})
  }

  const updateSetting = useCallback(async (key, value) => {
    latest.current.settings = { ...latest.current.settings, [key]: value }
    setSettings(latest.current.settings)
    await db.setSetting(key, value)
  }, [])

  const reload = async () => {
    const data = await db.loadAll()
    setJobs(data.jobs)
    setResumes(data.resumes)
  }

  // Screen first, then IndexedDB. A failed write reloads what is really stored.
  const persist = async (write) => {
    try {
      await write()
      updateSetting('lastLocalChange', Date.now()).catch(() => {})
      setChangeCount((n) => n + 1)
      return true
    } catch (e) {
      toast(`Could not save: ${e.message}`, 'error')
      reload().catch(() => {})
      return false
    }
  }

  // ---------- Jobs ----------
  const saveJob = (draft) => {
    const prev = latest.current.jobs.find((j) => j.id === draft.id)
    const job = finalizeJob(prev, draft)
    latest.current.jobs = prev ? latest.current.jobs.map((j) => (j.id === job.id ? job : j)) : [...latest.current.jobs, job]
    setJobs(latest.current.jobs)
    persist(() => db.putJob(job))
    return job
  }

  const moveJob = (id, status) => {
    const prev = latest.current.jobs.find((j) => j.id === id)
    if (prev && prev.status !== status) saveJob({ ...prev, status })
  }

  // Changing the round of an In Progress job; finalizeJob records it in the status history.
  const setRound = (id, round) => {
    const prev = latest.current.jobs.find((j) => j.id === id)
    if (prev && prev.status === 'inprogress' && ROUNDS.includes(round) && prev.round !== round) saveJob({ ...prev, round })
  }

  const deleteJob = async (job) => {
    const ok = await ask({
      title: 'Delete this job?',
      message: `${job.role} at ${job.company} will be removed. This cannot be undone.`,
      actions: [{ label: 'Cancel', value: false, cancel: true }, { label: 'Delete', value: true, destructive: true }],
    })
    if (!ok) return
    setJobs((list) => list.filter((j) => j.id !== job.id))
    persist(() => db.removeJob(job.id))
  }

  const addFollowUpComment = (id, status, comment) => {
    const prev = latest.current.jobs.find((j) => j.id === id)
    if (!prev) return
    const job = { ...prev, followUpLog: [{ status, comment, at: new Date().toISOString() }, ...prev.followUpLog], updatedAt: Date.now() }
    latest.current.jobs = latest.current.jobs.map((j) => (j.id === id ? job : j))
    setJobs(latest.current.jobs)
    persist(() => db.putJob(job))
  }

  // ---------- Google Drive ----------
  const driveError = useCallback((e) => {
    if (e instanceof drive.NeedsAuth) setDriveState((s) => ({ ...s, connected: false }))
    toast(e.message, 'error')
  }, [toast])

  const connectDrive = async () => {
    setDriveState((s) => ({ ...s, connecting: true }))
    try {
      await drive.connect()
      const folderId = await drive.ensureFolder(latest.current.settings.driveFolderId)
      await updateSetting('driveFolderId', folderId)
      setDriveState((s) => ({ ...s, connected: true, connecting: false, failed: false }))
      toast('Google Drive connected')
      const { lastLocalChange = 0, lastBackupAt = 0 } = latest.current.settings
      if (lastLocalChange > lastBackupAt) setChangeCount((n) => n + 1) // back up changes made while offline
      return true
    } catch (e) {
      setDriveState((s) => ({ ...s, connecting: false, connected: false }))
      toast(e.message, 'error')
      return false
    }
  }

  const disconnectDrive = () => {
    drive.disconnect()
    setDriveState((s) => ({ ...s, connected: false, failed: false }))
    toast('Google Drive disconnected')
  }

  const driveReady = () => drive.isConnected() && !!latest.current.settings.driveFolderId

  // Asks the user to connect when needed. The Connect click opens Google's sign-in pop-up.
  const ensureDrive = async (reason) => {
    if (driveReady()) return true
    const ok = await ask({
      title: 'Connect Google Drive',
      message: reason,
      actions: [{ label: 'Not now', value: false, cancel: true }, { label: 'Connect', value: true }],
    })
    return ok ? connectDrive() : false
  }

  // Tokens last about an hour. When one expires, say so instead of failing quietly.
  useEffect(() => {
    if (!driveState.connected) return
    const timer = setInterval(() => {
      if (!drive.isConnected()) {
        setDriveState((s) => ({ ...s, connected: false }))
        toast('Your Google session expired. Reconnect Google Drive to keep backing up.', 'error')
      }
    }, 30000)
    return () => clearInterval(timer)
  }, [driveState.connected, toast])

  const backupBusy = useRef(false)
  const backupAgain = useRef(false)
  const runBackup = useCallback(async (manual) => {
    if (backupBusy.current) {
      backupAgain.current = true
      return
    }
    backupBusy.current = true
    setDriveState((s) => ({ ...s, backingUp: true }))
    try {
      const exportedAt = new Date().toISOString()
      const { jobs: j, resumes: r, settings: s } = latest.current
      await drive.backup(s.driveFolderId, makeBackup(j, r, exportedAt))
      await updateSetting('lastBackupAt', Date.parse(exportedAt))
      setDriveState((st) => ({ ...st, failed: false }))
      if (manual) toast('Backed up to Google Drive')
    } catch (e) {
      setDriveState((st) => ({ ...st, failed: !(e instanceof drive.NeedsAuth) }))
      driveError(e)
    } finally {
      backupBusy.current = false
      setDriveState((st) => ({ ...st, backingUp: false }))
      if (backupAgain.current) {
        backupAgain.current = false
        setChangeCount((n) => n + 1)
      }
    }
  }, [driveError, toast, updateSetting])

  // Auto-backup a few seconds after changes stop.
  useEffect(() => {
    if (!changeCount || !driveState.connected) return
    const timer = setTimeout(() => runBackup(false), BACKUP_DELAY_MS)
    return () => clearTimeout(timer)
  }, [changeCount, driveState.connected, runBackup])

  const backupNow = async () => {
    if (await ensureDrive('Connect Google Drive to back up your jobs.')) runBackup(true)
  }

  const restoreFromDrive = async () => {
    if (!(await ensureDrive('Connect Google Drive to restore your backup.'))) return
    try {
      const raw = await drive.readBackup(latest.current.settings.driveFolderId)
      if (!raw) return toast('No backup found in Google Drive yet.')
      const data = parseBackup(raw)
      const backupAt = Date.parse(raw.exportedAt) || 0
      const localNewer = latest.current.jobs.length > 0 && (latest.current.settings.lastLocalChange || 0) > backupAt
      const ok = await ask({
        title: 'Restore from Google Drive?',
        message: `Backup from ${backupAt ? fmtDateTime(backupAt) : 'an unknown date'}: ${data.jobs.length} jobs, ${data.resumes.length} resumes. ${localNewer
          ? 'The data on this device is NEWER than this backup and will be overwritten.'
          : 'This replaces the jobs and resumes on this device.'}`,
        actions: [{ label: 'Cancel', value: false, cancel: true }, { label: localNewer ? 'Overwrite' : 'Restore', value: true, destructive: true }],
      })
      if (!ok) return
      await db.writeAll(data, { replace: true })
      setJobs(data.jobs)
      setResumes(data.resumes)
      await updateSetting('lastLocalChange', backupAt || Date.now())
      toast(`Restored ${data.jobs.length} jobs from Google Drive`)
    } catch (e) {
      driveError(e)
    }
  }

  // ---------- Resumes ----------
  const uploadResume = async (file) => {
    const ext = (file.name.split('.').pop() || '').toLowerCase()
    if (!RESUME_TYPES[ext] || !file.name.includes('.')) {
      toast('Only PDF, DOC or DOCX files can be uploaded.', 'error')
      return null
    }
    if (file.size > MAX_RESUME_BYTES) {
      toast(`That file is ${(file.size / 1048576).toFixed(1)} MB. The limit is 5 MB.`, 'error')
      return null
    }
    if (!(await ensureDrive('Resumes are stored in your Google Drive. Connect it to upload.'))) return null
    try {
      const typed = file.type ? file : new File([file], file.name, { type: RESUME_TYPES[ext] })
      const uploaded = await drive.uploadFile(latest.current.settings.driveFolderId, typed)
      const resume = {
        id: crypto.randomUUID(),
        name: file.name.replace(/\.[^.]+$/, ''),
        fileName: file.name,
        mimeType: typed.type,
        size: file.size,
        driveFileId: uploaded.id,
        webViewLink: uploaded.webViewLink || `https://drive.google.com/file/d/${uploaded.id}/view`,
        uploadedAt: new Date().toISOString(),
      }
      latest.current.resumes = [...latest.current.resumes, resume]
      setResumes(latest.current.resumes)
      await persist(() => db.putResume(resume))
      toast(`Uploaded ${file.name}`)
      return resume
    } catch (e) {
      driveError(e)
      return null
    }
  }

  const renameResume = (id, name) => {
    const prev = latest.current.resumes.find((r) => r.id === id)
    if (!prev || !name.trim()) return
    const resume = { ...prev, name: name.trim() }
    setResumes((list) => list.map((r) => (r.id === id ? resume : r)))
    persist(() => db.putResume(resume))
  }

  const deleteResume = async (resume) => {
    const used = latest.current.jobs.filter((j) => j.resumeId === resume.id).length
    const choice = await ask({
      title: `Delete "${resume.name}"?`,
      message: used
        ? `It is used in ${used} job${used === 1 ? '' : 's'}. Those cards will no longer show a resume.`
        : 'Remove it from this app only, or delete the file from Google Drive too.',
      actions: [
        { label: 'Remove from app only', value: 'app' },
        { label: 'Delete from Drive too', value: 'drive', destructive: true },
        { label: 'Cancel', value: null, cancel: true },
      ],
    })
    if (!choice) return
    if (choice === 'drive') {
      if (!(await ensureDrive('Connect Google Drive to delete the file there.'))) return
      try {
        await drive.deleteFile(resume.driveFileId)
      } catch (e) {
        return driveError(e)
      }
    }
    setResumes((list) => list.filter((r) => r.id !== resume.id))
    persist(() => db.removeResume(resume.id))
    toast(choice === 'drive' ? 'Deleted from the app and Google Drive' : 'Removed from the app. The file is still in Drive.')
  }

  // ---------- Local JSON backup ----------
  const exportJson = () => {
    const data = makeBackup(latest.current.jobs, latest.current.resumes, new Date().toISOString())
    download(`job-tracker-backup-${todayKey()}.json`, JSON.stringify(data, null, 2))
  }

  const importFile = async (file) => {
    try {
      const data = parseBackup(JSON.parse(await file.text()))
      if (!data.jobs.length && !data.resumes.length) throw new Error('No valid jobs found in this file.')
      const ok = await ask({
        title: 'Import this backup?',
        message: `${data.jobs.length} jobs and ${data.resumes.length} resumes will be added. Items with the same ID are replaced.${data.skipped ? ` ${data.skipped} invalid records will be skipped.` : ''}`,
        actions: [{ label: 'Cancel', value: false, cancel: true }, { label: 'Import', value: true }],
      })
      if (!ok) return
      if (await persist(() => db.writeAll(data))) {
        await reload()
        toast(`Imported ${data.jobs.length} jobs`)
      }
    } catch (e) {
      toast(`Import failed: ${e.message}`, 'error')
    }
  }

  const resumesById = useMemo(() => Object.fromEntries(resumes.map((r) => [r.id, r])), [resumes])

  const value = {
    ready, jobs, resumes, resumesById, settings, dark, toggleTheme,
    saveJob, moveJob, setRound, deleteJob, addFollowUpComment,
    driveState, hasClientId: drive.hasClientId, connectDrive, disconnectDrive, backupNow, restoreFromDrive,
    uploadResume, renameResume, deleteResume, exportJson, importFile,
  }
  return <DataContext.Provider value={value}>{children}</DataContext.Provider>
}
