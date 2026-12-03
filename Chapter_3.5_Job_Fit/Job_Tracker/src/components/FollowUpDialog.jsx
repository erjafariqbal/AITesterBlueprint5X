import { useState } from 'react'
import { X } from 'lucide-react'
import { useData } from '../store'
import { Modal, SourceChip, useLastValue } from '../ui'
import { fmtDateTime, fmtDay, keyOf } from '../lib/dates'
import { FOLLOW_UP_STATUSES, detectSource, newestFirst, pendingInfo } from '../lib/jobs'

function Body({ job, onClose }) {
  const { addFollowUpComment } = useData()
  const log = newestFirst(job.followUpLog)
  const [status, setStatus] = useState(log.find((e) => FOLLOW_UP_STATUSES.includes(e.status))?.status || 'Follow-up sent')
  const [comment, setComment] = useState('')
  const pending = pendingInfo(job)
  const source = detectSource(job.followUpLink)

  const add = (e) => {
    e.preventDefault()
    const text = comment.trim()
    if (!text) return
    addFollowUpComment(job.id, status, text)
    setComment('')
  }

  return (
    <>
      <header className="flex shrink-0 items-start gap-3 px-5 pt-5">
        <div className="min-w-0 flex-1">
          <h2 id="followup-title" className="truncate text-lg font-semibold">Follow-up · {job.company}</h2>
          <p className="muted truncate text-sm">{job.role}</p>
        </div>
        <button className="btn icon-btn" onClick={onClose} aria-label="Close"><X size={16} aria-hidden="true" /></button>
      </header>

      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 pb-6 pt-3">
        <div className="flex flex-wrap gap-2">
          {job.followUpLink && (
            <SourceChip link={job.followUpLink}>Open {source === 'Link' ? '' : `${source} `}conversation</SourceChip>
          )}
          <span className="chip" data-testid="pending-since">
            {pending
              ? `Pending since ${fmtDay(keyOf(job.followUpLinkAddedAt))} · ${pending.label}`
              : job.status === 'rejected' ? 'Follow-up closed automatically' : 'No follow-up link'}
          </span>
        </div>

        <fieldset>
          <legend className="muted mb-2 text-xs font-semibold uppercase tracking-wide">Current status</legend>
          <div role="radiogroup" aria-label="Current status" className="flex flex-wrap gap-1.5">
            {FOLLOW_UP_STATUSES.map((s) => (
              <button key={s} type="button" role="radio" aria-checked={status === s} className="chip px-3 py-1" onClick={() => setStatus(s)}>{s}</button>
            ))}
          </div>
        </fieldset>

        <form onSubmit={add}>
          <label htmlFor="followup-comment" className="muted text-xs font-semibold uppercase tracking-wide">Add a comment</label>
          <textarea id="followup-comment" className="field mt-2" rows={3} value={comment} onChange={(e) => setComment(e.target.value)}
            placeholder="e.g. Sent a follow-up email to the recruiter" />
          <div className="mt-2 flex justify-end">
            <button type="submit" className="btn btn-primary" disabled={!comment.trim()}>Add comment</button>
          </div>
        </form>

        <section aria-labelledby="activity-title">
          <h3 id="activity-title" className="muted text-xs font-semibold uppercase tracking-wide">Activity</h3>
          {log.length ? (
            <ol className="mt-3 space-y-3 border-l-2 hairline pl-4" data-testid="activity">
              {log.map((e, i) => (
                <li key={`${e.at}-${i}`} className="relative">
                  <span className="absolute -left-[23px] top-1.5 h-2.5 w-2.5 rounded-full bg-[var(--blue)] ring-4 ring-[var(--glass-modal)]" aria-hidden="true" />
                  <p className="text-sm"><b>{e.status}</b> <span className="muted text-xs">· {fmtDateTime(e.at)}</span></p>
                  {e.comment && <p className="muted text-sm">{e.comment}</p>}
                </li>
              ))}
            </ol>
          ) : <p className="muted mt-2 text-sm">No activity yet.</p>}
        </section>
      </div>
    </>
  )
}

export default function FollowUpDialog({ jobId, onClose }) {
  const { jobs } = useData()
  const shownId = useLastValue(jobId)
  const job = jobs.find((j) => j.id === shownId)
  return (
    <Modal open={!!jobId && !!job} onClose={onClose} labelledBy="followup-title">
      {job && <Body key={job.id} job={job} onClose={onClose} />}
    </Modal>
  )
}
