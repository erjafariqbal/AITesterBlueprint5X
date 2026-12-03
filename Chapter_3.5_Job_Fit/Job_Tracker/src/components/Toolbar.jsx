import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChartColumn, Cloud, CloudAlert, CloudCheck, CloudOff, Download, LoaderCircle, Moon, Plus, RefreshCw, Search, Sun, Upload } from 'lucide-react'
import { useData } from '../store'
import { Segmented } from '../ui'
import { relTime } from '../lib/dates'

const isMac = /Mac|iPhone|iPad/.test(navigator.userAgent)

function DriveStatusButton({ onClick }) {
  const { driveState, settings } = useData()
  const [, setTick] = useState(0)
  useEffect(() => {
    const timer = setInterval(() => setTick((n) => n + 1), 30000) // keeps "2m ago" current
    return () => clearInterval(timer)
  }, [])

  let label = 'Not connected'
  let Icon = CloudOff
  let spin = false
  if (driveState.connecting) [label, Icon, spin] = ['Connecting…', LoaderCircle, true]
  else if (!driveState.connected) [label, Icon] = ['Not connected', CloudOff]
  else if (driveState.backingUp) [label, Icon, spin] = ['Backing up…', RefreshCw, true]
  else if (driveState.failed) [label, Icon] = ['Backup failed', CloudAlert]
  else if (settings.lastBackupAt) [label, Icon] = [`Backed up ${relTime(settings.lastBackupAt)}`, CloudCheck]
  else [label, Icon] = ['Connected', Cloud]

  return (
    <button className={`btn ${driveState.failed ? 'btn-danger' : ''}`} onClick={onClick} data-testid="drive-status"
      aria-label={`Google Drive: ${label}. Open Google Drive and resumes`}>
      <Icon size={15} className={spin ? 'animate-spin motion-reduce:animate-none' : ''} aria-hidden="true" />
      <span className="hidden sm:inline">{label}</span>
    </button>
  )
}

export default function Toolbar({ query, setQuery, sort, setSort, onAdd, onOpenDrive }) {
  const { dark, toggleTheme, exportJson, importFile, jobs } = useData()
  const navigate = useNavigate()
  const searchRef = useRef(null)
  const fileRef = useRef(null)

  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        searchRef.current?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <header className="glass sticky top-0 z-30 flex flex-wrap items-center gap-x-3 gap-y-2 border-x-0 border-t-0 px-4 py-3 lg:px-6">
      <h1 className="mr-1 text-[28px] font-bold tracking-tight lg:text-[34px]">Job Tracker</h1>
      <div className="relative min-w-[200px] flex-1 lg:max-w-xs">
        <Search size={16} className="muted pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
        <input ref={searchRef} type="search" className="field pl-10 pr-16" placeholder="Search company or role"
          aria-label="Search company or role" value={query} onChange={(e) => setQuery(e.target.value)} />
        {!query && (
          <kbd className="muted pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 rounded-md border hairline px-1.5 text-[11px] font-medium">
            {isMac ? '⌘K' : 'Ctrl K'}
          </kbd>
        )}
      </div>
      <Segmented label="Sort cards by date" value={sort} onChange={setSort}
        options={[{ value: 'newest', label: 'Newest' }, { value: 'oldest', label: 'Oldest' }]} />
      <div className="ml-auto flex flex-wrap items-center gap-2">
        <button className="btn icon-btn" onClick={toggleTheme} aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}>
          {dark ? <Sun size={16} aria-hidden="true" /> : <Moon size={16} aria-hidden="true" />}
        </button>
        <button className="btn" onClick={() => fileRef.current.click()}>
          <Upload size={15} aria-hidden="true" /><span className="sr-only xl:not-sr-only">Import</span>
        </button>
        <input ref={fileRef} type="file" accept=".json,application/json" hidden data-testid="import-input"
          onChange={(e) => {
            const file = e.target.files[0]
            e.target.value = ''
            if (file) importFile(file)
          }} />
        <button className="btn" onClick={exportJson} disabled={!jobs.length}>
          <Download size={15} aria-hidden="true" /><span className="sr-only xl:not-sr-only">Export</span>
        </button>
        <DriveStatusButton onClick={onOpenDrive} />
        <button className="btn" onClick={() => navigate('/report')}>
          <ChartColumn size={15} aria-hidden="true" />Report
        </button>
        <button className="btn btn-primary" onClick={onAdd}>
          <Plus size={16} aria-hidden="true" />Add Job
        </button>
      </div>
    </header>
  )
}
