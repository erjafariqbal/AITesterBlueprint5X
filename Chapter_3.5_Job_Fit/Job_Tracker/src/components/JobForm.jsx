import { useRef, useState } from 'react'
import { LoaderCircle, Upload } from 'lucide-react'
import { useData } from '../store'
import { Modal, Segmented, SourceChip, useLastValue } from '../ui'
import { DEFAULT_ROUND, ROUNDS, STATUSES, safeUrl } from '../lib/jobs'

function Row({ id, label, error, children }) {
  return (
    <div className="ios-row px-4 py-2.5">
      <div className="flex items-center gap-3">
        <label htmlFor={id} className="row-label w-[7.5rem] shrink-0">{label}</label>
        <div className="flex min-w-0 flex-1 items-center gap-2">{children}</div>
      </div>
      {error && <p className="mt-1 pl-[8.25rem] text-xs text-[var(--danger)]" role="alert">{error}</p>}
    </div>
  )
}

function FormBody({ initial, onClose }) {
  const { saveJob, resumes, uploadResume } = useData()
  const [form, setForm] = useState(initial)
  const [errors, setErrors] = useState({})
  const [uploading, setUploading] = useState(false)
  const fileRef = useRef(null)
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }))

  const submit = (e) => {
    e.preventDefault()
    const found = {}
    if (!form.company.trim()) found.company = 'Company name is required'
    if (!form.role.trim()) found.role = 'Job title is required'
    if (form.url.trim() && !safeUrl(form.url)) found.url = 'Enter a full link starting with https://'
    if (form.followUpLink.trim() && !safeUrl(form.followUpLink)) found.followUpLink = 'Enter a full link starting with https://'
    if (!form.dateApplied) found.dateApplied = 'Pick a date'
    setErrors(found)
    if (Object.keys(found).length) return
    saveJob({
      ...form,
      company: form.company.trim(),
      role: form.role.trim(),
      url: safeUrl(form.url),
      followUpLink: safeUrl(form.followUpLink),
      salary: form.salary.trim(),
      notes: form.notes.trim(),
    })
    onClose()
  }

  const onFile = async (e) => {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file) return
    setUploading(true)
    const resume = await uploadResume(file)
    setUploading(false)
    if (resume) setForm((f) => ({ ...f, resumeId: resume.id }))
  }

  return (
    <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
      <header className="flex shrink-0 items-center justify-between px-5 pb-2 pt-4">
        <button type="button" className="text-[15px] text-[var(--blue)]" onClick={onClose}>Cancel</button>
        <h2 id="job-form-title" className="text-[17px] font-semibold">{initial.id ? 'Edit Job' : 'New Job'}</h2>
        <button type="submit" className="text-[15px] font-semibold text-[var(--blue)]">Save</button>
      </header>

      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 pb-6 pt-2">
        <div className="ios-group">
          <Row id="jf-company" label="Company *" error={errors.company}>
            <input id="jf-company" className="row-input" value={form.company} onChange={set('company')} placeholder="Required" autoFocus />
          </Row>
          <Row id="jf-role" label="Role *" error={errors.role}>
            <input id="jf-role" className="row-input" value={form.role} onChange={set('role')} placeholder="Required" />
          </Row>
        </div>

        <div>
          <div className="ios-group">
            <Row id="jf-url" label="LinkedIn URL" error={errors.url}>
              <input id="jf-url" type="url" className="row-input" value={form.url} onChange={set('url')} placeholder="https://www.linkedin.com/jobs/view/…" />
            </Row>
            <Row id="jf-followup" label="Follow-up link" error={errors.followUpLink}>
              <input id="jf-followup" type="url" className="row-input" value={form.followUpLink} onChange={set('followUpLink')} placeholder="Gmail, Naukri or LinkedIn chat" />
              <SourceChip link={form.followUpLink} />
            </Row>
          </div>
          <p className="muted mt-1.5 px-4 text-xs">The Pending day count starts the day you add a follow-up link.</p>
        </div>

        <div className="ios-group">
          <Row id="jf-resume" label="Resume used">
            <select id="jf-resume" className="row-input" value={form.resumeId} onChange={set('resumeId')}>
              <option value="">{resumes.length ? 'None' : 'No resumes yet'}</option>
              {resumes.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </select>
            <button type="button" className="btn shrink-0 px-3 py-1.5 text-xs" onClick={() => fileRef.current.click()} disabled={uploading}>
              {uploading ? <LoaderCircle size={13} className="animate-spin" aria-hidden="true" /> : <Upload size={13} aria-hidden="true" />}
              {uploading ? 'Uploading…' : 'Upload'}
            </button>
            <input ref={fileRef} type="file" hidden accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={onFile} />
          </Row>
          <Row id="jf-date" label="Date applied" error={errors.dateApplied}>
            <input id="jf-date" type="date" className="row-input" value={form.dateApplied} onChange={set('dateApplied')} />
          </Row>
          <Row id="jf-salary" label="Salary range">
            <input id="jf-salary" className="row-input" value={form.salary} onChange={set('salary')} placeholder="₹25-30 LPA or $150-180K" />
          </Row>
        </div>

        <div className="ios-group">
          <div className="px-4 py-3">
            <p className="row-label mb-2">Status</p>
            <div className="-mx-1 overflow-x-auto px-1 pb-1">
              <Segmented small label="Status" value={form.status}
                onChange={(status) => setForm((f) => ({ ...f, status, round: status === 'inprogress' && !ROUNDS.includes(f.round) ? DEFAULT_ROUND : f.round }))}
                options={STATUSES.map((s) => ({ value: s.id, label: s.title }))} />
            </div>
          </div>
          {form.status === 'inprogress' && (
            <Row id="jf-round" label="Round">
              <select id="jf-round" className="row-input" value={form.round || DEFAULT_ROUND} onChange={set('round')}>
                {ROUNDS.map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
            </Row>
          )}
        </div>

        <div className="ios-group">
          <div className="ios-row px-4 py-3">
            <label htmlFor="jf-notes" className="row-label mb-1 block">Notes</label>
            <textarea id="jf-notes" className="row-input resize-y" rows={4} value={form.notes} onChange={set('notes')} placeholder="Recruiter name, referral info…" />
          </div>
        </div>
      </div>
    </form>
  )
}

export default function JobForm({ draft, onClose }) {
  const shown = useLastValue(draft)
  return (
    <Modal open={!!draft} onClose={onClose} labelledBy="job-form-title" sheetOnTablet>
      {shown && <FormBody key={shown.id || shown.status + shown.dateApplied} initial={shown} onClose={onClose} />}
    </Modal>
  )
}
