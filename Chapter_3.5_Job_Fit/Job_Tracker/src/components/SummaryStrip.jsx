import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { useData } from '../store'
import { Segmented } from '../ui'
import { fmtRange, inRange, rangeFor } from '../lib/dates'
import { RESPONDED_STAGES, STATUS } from '../lib/jobs'

const PERIODS = [
  { value: 'today', label: 'Today' },
  { value: 'thisWeek', label: 'This Week' },
  { value: 'thisMonth', label: 'This Month' },
]

export default function SummaryStrip() {
  const { jobs } = useData()
  const navigate = useNavigate()
  const [period, setPeriod] = useState('thisWeek')
  const range = rangeFor(period)

  // Jobs that moved into a stage during the period, from their status history.
  const movedInto = (stage) => jobs.filter((j) => j.statusHistory.some((h) => h.status === stage && inRange(h.at, range))).length
  const applied = movedInto('applied')
  // Response rate: jobs that reached Interview, In Progress or Offer during the period, each counted once.
  const responded = jobs.filter((j) => j.statusHistory.some((h) => RESPONDED_STAGES.includes(h.status) && inRange(h.at, range))).length
  const tiles = [
    { label: 'Applied', value: applied, color: STATUS.applied.color },
    { label: 'Follow-ups', value: movedInto('followup'), color: STATUS.followup.color },
    { label: 'Interviews', value: movedInto('interview'), color: STATUS.interview.color },
    { label: 'In Progress', value: movedInto('inprogress'), color: STATUS.inprogress.color },
    { label: 'Offers', value: movedInto('offer'), color: STATUS.offer.color },
    { label: 'Rejected', value: movedInto('rejected'), color: STATUS.rejected.color },
    { label: 'Response rate', value: applied ? `${Math.round((responded / applied) * 100)}%` : '—', color: '#8E8E93' },
  ]

  return (
    <section className="glass shrink-0 rounded-[24px] p-4" aria-labelledby="summary-title">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h2 id="summary-title" className="text-lg font-semibold">Summary</h2>
        <span className="muted text-sm" data-testid="summary-range">{fmtRange(range, { weekday: true })}</span>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <Segmented label="Summary period" value={period} onChange={setPeriod} options={PERIODS} />
          <button className="btn" onClick={() => navigate('/report')}>View Report<ChevronRight size={15} aria-hidden="true" /></button>
        </div>
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
        {tiles.map((t) => (
          <div key={t.label} className="glass-strong rounded-[18px] px-3.5 py-2.5" data-testid={`tile-${t.label}`}>
            <dt className="muted flex items-center gap-1.5 text-xs font-medium">
              <span className="h-2 w-2 rounded-full" style={{ background: t.color, boxShadow: `0 0 8px ${t.color}` }} aria-hidden="true" />
              {t.label}
            </dt>
            <dd className="mt-0.5 text-2xl font-semibold tabular-nums">{t.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
