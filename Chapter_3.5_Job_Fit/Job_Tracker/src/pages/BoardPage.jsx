import { useCallback, useState } from 'react'
import { Plus } from 'lucide-react'
import { useData } from '../store'
import { newDraft } from '../lib/jobs'
import Toolbar from '../components/Toolbar'
import SummaryStrip from '../components/SummaryStrip'
import Board from '../components/Board'
import JobForm from '../components/JobForm'
import FollowUpDialog from '../components/FollowUpDialog'
import DrivePanel from '../components/DrivePanel'

export default function BoardPage() {
  const { jobs, ready } = useData()
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState('newest')
  const [draft, setDraft] = useState(null)
  const [followUpId, setFollowUpId] = useState(null)
  const [driveOpen, setDriveOpen] = useState(false)

  const term = query.trim().toLowerCase()
  const visible = term ? jobs.filter((j) => `${j.company} ${j.role}`.toLowerCase().includes(term)) : jobs
  const add = (status = 'applied') => setDraft(newDraft(status))
  const closeForm = useCallback(() => setDraft(null), [])
  const closeFollowUp = useCallback(() => setFollowUpId(null), [])
  const closeDrive = useCallback(() => setDriveOpen(false), [])

  return (
    <div className="flex h-dvh flex-col">
      <Toolbar query={query} setQuery={setQuery} sort={sort} setSort={setSort} onAdd={() => add()} onOpenDrive={() => setDriveOpen(true)} />
      <main className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4 lg:px-6">
        <SummaryStrip />
        {ready && <Board jobs={visible} sort={sort} onAdd={add} onEdit={setDraft} onFollowUp={setFollowUpId} />}
      </main>
      {!draft && !followUpId && !driveOpen && (
        <button className="fab lg:hidden" onClick={() => add()} aria-label="Add job"><Plus size={24} aria-hidden="true" /></button>
      )}
      <JobForm draft={draft} onClose={closeForm} />
      <FollowUpDialog jobId={followUpId} onClose={closeFollowUp} />
      <DrivePanel open={driveOpen} onClose={closeDrive} />
    </div>
  )
}
