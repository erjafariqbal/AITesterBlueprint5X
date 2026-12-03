import { useRef, useState } from 'react'
import { CloudDownload, CloudUpload, ExternalLink, FileText, HardDrive, LoaderCircle, Pencil, Trash2, Upload, X } from 'lucide-react'
import { useData } from '../store'
import { Modal } from '../ui'
import { fmtDateTime, fmtDay, keyOf, relTime } from '../lib/dates'
import { fileSize, fileType } from '../lib/jobs'
import { FOLDER_PATH } from '../lib/drive'

function ResumeRow({ resume, used }) {
  const { renameResume, deleteResume } = useData()
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState(resume.name)

  const save = (e) => {
    e.preventDefault()
    if (!name.trim()) return
    renameResume(resume.id, name)
    setEditing(false)
  }

  return (
    <li className="flex flex-wrap items-center gap-3 px-4 py-3">
      <FileText size={20} className="muted shrink-0" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        {editing ? (
          <form onSubmit={save} className="flex items-center gap-2">
            <input className="field py-1.5" value={name} onChange={(e) => setName(e.target.value)} aria-label="Resume name" autoFocus
              onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setEditing(false); setName(resume.name) } }} />
            <button type="submit" className="btn btn-primary py-1.5" disabled={!name.trim()}>Save</button>
          </form>
        ) : (
          <>
            <p className="truncate text-sm font-semibold">{resume.name}</p>
            <p className="muted text-xs">
              {fileType(resume.fileName)} · {fileSize(resume.size)} · Uploaded {fmtDay(keyOf(resume.uploadedAt))} · Used in {used} job{used === 1 ? '' : 's'}
            </p>
          </>
        )}
      </div>
      {!editing && (
        <div className="flex items-center gap-1.5">
          {resume.webViewLink && (
            <a className="btn px-3 py-1.5 text-xs" href={resume.webViewLink} target="_blank" rel="noopener noreferrer">
              <ExternalLink size={13} aria-hidden="true" />Open in Drive
            </a>
          )}
          <button className="btn icon-btn" onClick={() => setEditing(true)} aria-label={`Rename ${resume.name}`}><Pencil size={14} aria-hidden="true" /></button>
          <button className="btn icon-btn btn-danger" onClick={() => deleteResume(resume)} aria-label={`Delete ${resume.name}`}><Trash2 size={14} aria-hidden="true" /></button>
        </div>
      )}
    </li>
  )
}

export default function DrivePanel({ open, onClose }) {
  const { jobs, resumes, settings, driveState, hasClientId, connectDrive, disconnectDrive, backupNow, restoreFromDrive, uploadResume } = useData()
  const [uploading, setUploading] = useState(false)
  const fileRef = useRef(null)

  const onFile = async (e) => {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file) return
    setUploading(true)
    await uploadResume(file)
    setUploading(false)
  }

  return (
    <Modal open={open} onClose={onClose} labelledBy="drive-title" wide>
      <header className="flex shrink-0 items-center gap-3 px-5 pt-5">
        <HardDrive size={20} aria-hidden="true" />
        <h2 id="drive-title" className="flex-1 text-lg font-semibold">Google Drive &amp; Resumes</h2>
        <button className="btn icon-btn" onClick={onClose} aria-label="Close"><X size={16} aria-hidden="true" /></button>
      </header>

      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 pb-6 pt-4">
        <section className="ios-group space-y-3 p-4" aria-label="Connection">
          {!hasClientId && (
            <p className="text-sm text-[var(--danger)]">
              Google Drive is not set up. Add <code>VITE_GOOGLE_CLIENT_ID</code> to <code>.env.local</code> and restart the dev server.
            </p>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <span className={`h-2.5 w-2.5 rounded-full ${driveState.connected ? 'bg-[#30D158]' : 'bg-slate-400'}`} aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">{driveState.connected ? 'Connected' : 'Not connected'}</p>
              <p className="muted text-xs">
                {driveState.connected ? FOLDER_PATH : 'Connect to upload resumes and back up your jobs. The app can only see files it creates.'}
              </p>
            </div>
            {driveState.connected
              ? <button className="btn btn-danger" onClick={disconnectDrive}>Disconnect</button>
              : <button className="btn btn-primary" onClick={connectDrive} disabled={!hasClientId || driveState.connecting}>
                  {driveState.connecting && <LoaderCircle size={14} className="animate-spin" aria-hidden="true" />}Connect Google Drive
                </button>}
          </div>
          <div className="flex flex-wrap items-center gap-2 border-t hairline pt-3">
            <p className="muted mr-auto text-xs">
              {settings.lastBackupAt ? `Last backup: ${fmtDateTime(settings.lastBackupAt)} (${relTime(settings.lastBackupAt)})` : 'Not backed up yet'}
              {driveState.connected && ' · Auto-backup is on'}
            </p>
            <button className="btn" onClick={backupNow} disabled={!hasClientId || driveState.backingUp}>
              <CloudUpload size={15} aria-hidden="true" />{driveState.backingUp ? 'Backing up…' : 'Back up now'}
            </button>
            <button className="btn" onClick={restoreFromDrive} disabled={!hasClientId}>
              <CloudDownload size={15} aria-hidden="true" />Restore from Drive
            </button>
          </div>
        </section>

        <section aria-labelledby="resumes-title">
          <div className="flex flex-wrap items-center gap-2">
            <div className="mr-auto">
              <h3 id="resumes-title" className="font-semibold">Resumes ({resumes.length})</h3>
              <p className="muted text-xs">PDF, DOC or DOCX, up to 5 MB. Stored in {FOLDER_PATH}.</p>
            </div>
            <button className="btn btn-primary" onClick={() => fileRef.current.click()} disabled={uploading || !hasClientId}>
              {uploading ? <LoaderCircle size={15} className="animate-spin" aria-hidden="true" /> : <Upload size={15} aria-hidden="true" />}
              {uploading ? 'Uploading…' : 'Upload Resume'}
            </button>
            <input ref={fileRef} type="file" hidden accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={onFile} />
          </div>
          {resumes.length ? (
            <ul className="ios-group mt-3">
              {resumes.map((r) => <ResumeRow key={r.id} resume={r} used={jobs.filter((j) => j.resumeId === r.id).length} />)}
            </ul>
          ) : (
            <p className="muted mt-3 text-sm">No resumes yet.</p>
          )}
        </section>
      </div>
    </Modal>
  )
}
