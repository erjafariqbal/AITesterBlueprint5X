import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown, CircleCheck, Clock, FileText, Layers, Pause, Pencil, Trash2 } from 'lucide-react'
import { useData } from '../store'
import { LinkedinIcon, SourceChip } from '../ui'
import { agoLabel } from '../lib/dates'
import { ROUNDS, STATUS, newestFirst, pendingInfo } from '../lib/jobs'

const TONES = {
  grey: 'bg-slate-500/15 text-slate-700 dark:text-slate-200',
  amber: 'bg-amber-400/25 text-amber-900 dark:text-amber-200',
  orange: 'bg-orange-500/20 text-orange-900 dark:text-orange-200',
  red: 'bg-red-500/20 text-red-800 dark:text-red-200',
}

// Stops a press on a link or button inside a card from starting a drag.
const stop = (e) => e.stopPropagation()
const noDrag = { onMouseDown: stop, onTouchStart: stop, onDoubleClick: stop }

const roundClass = (round) => (round === 'On Hold'
  ? 'bg-slate-500/15 text-slate-700 dark:text-slate-200'
  : 'bg-[#5E5CE6]/15 text-[#3634a3] dark:text-[#c9c8ff]')
const RoundIcon = ({ round }) => (round === 'On Hold'
  ? <Pause size={11} aria-hidden="true" data-testid="round-hold-icon" />
  : <Layers size={11} aria-hidden="true" />)

// Round pill on In Progress cards. The menu is rendered in a portal so neighbouring cards cannot cover it.
function RoundPill({ job, interactive }) {
  const { setRound } = useData()
  const [menu, setMenu] = useState(null) // { top, left } while open
  const pillRef = useRef(null)
  const menuRef = useRef(null)
  const cls = `chip border-transparent font-semibold ${roundClass(job.round)}`

  useEffect(() => {
    if (!menu) return
    const close = () => setMenu(null)
    const onDown = (e) => {
      if (!pillRef.current?.contains(e.target) && !menuRef.current?.contains(e.target)) close()
    }
    const onKey = (e) => {
      if (e.key !== 'Escape') return
      e.stopImmediatePropagation()
      close()
      pillRef.current?.focus()
    }
    document.addEventListener('mousedown', onDown, true)
    window.addEventListener('keydown', onKey, true)
    window.addEventListener('scroll', close, true)
    window.addEventListener('resize', close)
    menuRef.current?.querySelector('[aria-checked="true"]')?.focus()
    return () => {
      document.removeEventListener('mousedown', onDown, true)
      window.removeEventListener('keydown', onKey, true)
      window.removeEventListener('scroll', close, true)
      window.removeEventListener('resize', close)
    }
  }, [menu])

  if (!interactive) return <span className={cls}><RoundIcon round={job.round} />{job.round}</span>

  const toggle = () => {
    if (menu) return setMenu(null)
    const r = pillRef.current.getBoundingClientRect()
    setMenu({ top: r.bottom + 4, left: Math.min(r.left, window.innerWidth - 176) })
  }

  return (
    <>
      <button ref={pillRef} type="button" {...noDrag} onClick={toggle} className={cls} data-testid="round-pill" data-round={job.round}
        aria-haspopup="menu" aria-expanded={!!menu} aria-label={`Round: ${job.round}. Change round`}>
        <RoundIcon round={job.round} />{job.round}<ChevronDown size={11} aria-hidden="true" className="opacity-70" />
      </button>
      {menu && createPortal(
        <div ref={menuRef} role="menu" aria-label={`Round for ${job.company}`} style={{ top: menu.top, left: menu.left }}
          className="glass-modal fixed z-50 w-[168px] rounded-[16px] p-1">
          {ROUNDS.map((r) => (
            <button key={r} type="button" role="menuitemradio" aria-checked={r === job.round}
              onClick={() => { setRound(job.id, r); setMenu(null) }}
              className="flex w-full items-center gap-2 rounded-[12px] px-2.5 py-1.5 text-left text-[13px] hover:bg-black/5 focus:bg-black/5 dark:hover:bg-white/10 dark:focus:bg-white/10">
              <span className="grid w-3 place-items-center">{r === 'On Hold' && <Pause size={11} aria-hidden="true" />}</span>
              <span className="flex-1">{r}</span>
              {r === job.round && <Check size={13} aria-hidden="true" className="text-[var(--blue)]" />}
            </button>
          ))}
        </div>,
        document.body,
      )}
    </>
  )
}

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

      {job.status === 'inprogress' && job.round && (
        <div className="mt-2 flex">
          <RoundPill job={job} interactive={!lifted} />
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
