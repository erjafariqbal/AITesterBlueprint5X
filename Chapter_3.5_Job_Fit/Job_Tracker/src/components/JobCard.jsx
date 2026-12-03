import { CircleCheck, Clock, FileText, Pencil, Trash2 } from 'lucide-react'
import { useData } from '../store'
import { LinkedinIcon, SourceChip } from '../ui'
import { agoLabel } from '../lib/dates'
import { STATUS, newestFirst, pendingInfo } from '../lib/jobs'

const TONES = {
  grey: 'bg-slate-500/15 text-slate-700 dark:text-slate-200',
  amber: 'bg-amber-400/25 text-amber-900 dark:text-amber-200',
  orange: 'bg-orange-500/20 text-orange-900 dark:text-orange-200',
  red: 'bg-red-500/20 text-red-800 dark:text-red-200',
}

// Stops a press on a link or button inside a card from starting a drag.
const stop = (e) => e.stopPropagation()
const noDrag = { onMouseDown: stop, onTouchStart: stop, onDoubleClick: stop }

export default function JobCard({ job, onEdit, onFollowUp, lifted = false }) {
  const { resumesById, deleteJob } = useData()
  const color = STATUS[job.status].color
  const resume = resumesById[job.resumeId]
  const pending = pendingInfo(job)
  const latest = newestFirst(job.followUpLog)[0]
  const closed = job.status === 'rejected' && !!job.followUpLink

  return (
    <article className="glass-strong rounded-[20px] p-3.5" data-testid="job-card"
      style={{ borderLeft: `3px solid ${color}`, boxShadow: `${lifted ? 'var(--shadow-lift)' : 'var(--shadow)'}, -6px 0 16px -10px ${color}` }}>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-[15px] font-semibold leading-tight">{job.company}</h3>
          <p className="muted mt-0.5 truncate text-[13px]">{job.role}</p>
        </div>
        {job.url && (
          <a href={job.url} target="_blank" rel="noopener noreferrer" {...noDrag}
            aria-label={`Open LinkedIn job for ${job.role} at ${job.company}`}
            className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[#0a66c2] text-white shadow-sm hover:brightness-110">
            <LinkedinIcon size={13} />
          </a>
        )}
      </div>

      {(resume || job.salary) && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {resume && (resume.webViewLink
            ? <a href={resume.webViewLink} target="_blank" rel="noopener noreferrer" {...noDrag} className="chip hover:brightness-95" title="Open resume in Google Drive">
                <FileText size={12} aria-hidden="true" /><span className="truncate">{resume.name}</span>
              </a>
            : <span className="chip"><FileText size={12} aria-hidden="true" /><span className="truncate">{resume.name}</span></span>)}
          {job.salary && <span className="muted text-xs font-medium">{job.salary}</span>}
        </div>
      )}

      {pending && (
        <>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <button type="button" {...noDrag} onClick={() => onFollowUp?.(job.id)} data-testid="pending-badge" data-tone={pending.tone}
              className={`chip border-transparent font-semibold ${TONES[pending.tone]}`} aria-label={`Pending follow-up: ${pending.label}. Open follow-up`}>
              <Clock size={12} aria-hidden="true" />Pending · {pending.label}
            </button>
            <SourceChip link={job.followUpLink} {...noDrag} />
          </div>
          {latest && (
            <p className="mt-1.5 truncate text-xs" data-testid="latest-comment">
              <b>{latest.status}</b> <span className="muted">{latest.comment}</span>
            </p>
          )}
        </>
      )}

      {closed && (
        <button type="button" {...noDrag} onClick={() => onFollowUp?.(job.id)} className="muted mt-2 flex items-center gap-1 text-left text-xs hover:underline">
          <CircleCheck size={12} aria-hidden="true" />Follow-up closed automatically
        </button>
      )}

      <div className="muted mt-2.5 flex items-center justify-between text-xs">
        <span>{agoLabel(job.dateApplied)}</span>
        {!lifted && (
          <span className="flex">
            <button type="button" {...noDrag} onClick={() => onEdit?.(job)} aria-label={`Edit ${job.company}`}
              className="grid h-7 w-7 place-items-center rounded-full hover:bg-black/5 hover:text-[var(--text)] dark:hover:bg-white/10">
              <Pencil size={14} aria-hidden="true" />
            </button>
            <button type="button" {...noDrag} onClick={() => deleteJob(job)} aria-label={`Delete ${job.company}`}
              className="grid h-7 w-7 place-items-center rounded-full hover:bg-black/5 hover:text-[var(--danger)] dark:hover:bg-white/10">
              <Trash2 size={14} aria-hidden="true" />
            </button>
          </span>
        )}
      </div>
    </article>
  )
}
