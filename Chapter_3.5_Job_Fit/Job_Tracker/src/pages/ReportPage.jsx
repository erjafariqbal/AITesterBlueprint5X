import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowDown, ArrowUp, ChevronLeft, FileDown, LoaderCircle, RotateCcw } from 'lucide-react'
import { useData } from '../store'
import { Segmented, useUi } from '../ui'
import { PRESETS, agoLabel, daysBetween, fmtDateTime, fmtDay, fmtRange, inRange, presetLabel, rangeFor, todayKey } from '../lib/dates'
import { RESPONDED_STAGES, ROUNDS, STATUS, STATUSES, hasApplied, reachedStages, statusLabel } from '../lib/jobs'
import { exportReportPdf } from '../lib/pdf'

const DEFAULTS = { preset: 'last30', from: '', to: '', company: '', keyword: '', hiddenStatuses: [], hiddenResumes: [], salary: 'all' }
const NO_RESUME = 'none'

const COLUMNS = [
  { key: 'company', label: 'Company' },
  { key: 'role', label: 'Role' },
  { key: 'resume', label: 'Resume' },
  { key: 'dateApplied', label: 'Date Applied' },
  { key: 'status', label: 'Status' },
  { key: 'days', label: 'Days Since' },
  { key: 'salary', label: 'Salary' },
]

const pct = (part, whole) => (whole ? `${Math.round((part / whole) * 100)}%` : '0%')
const toggle = (list, value) => (list.includes(value) ? list.filter((v) => v !== value) : [...list, value])

function Panel({ title, children, className = '' }) {
  return (
    <section className={`glass rounded-[24px] p-4 lg:p-5 ${className}`}>
      {title && <h2 className="mb-3 text-[17px] font-semibold">{title}</h2>}
      {children}
    </section>
  )
}

export default function ReportPage() {
  const { jobs, resumes, resumesById, ready } = useData()
  const { toast } = useUi()
  const navigate = useNavigate()
  const [draft, setDraft] = useState(DEFAULTS)
  const [applied, setApplied] = useState(DEFAULTS)
  const [sort, setSort] = useState({ key: 'dateApplied', dir: 'desc' })
  const [exporting, setExporting] = useState(false)

  const range = rangeFor(applied.preset, applied)
  const draftRange = rangeFor(draft.preset, draft)
  const dirty = JSON.stringify(draft) !== JSON.stringify(applied)
  const resumeKey = (job) => (resumesById[job.resumeId] ? job.resumeId : NO_RESUME)
  const resumeName = (key) => (key === NO_RESUME ? 'No resume' : resumesById[key]?.name)

  const matched = useMemo(() => {
    const company = applied.company.trim().toLowerCase()
    const keyword = applied.keyword.trim().toLowerCase()
    return jobs.filter((j) => {
      const dated = inRange(j.dateApplied, range) || j.statusHistory.some((h) => inRange(h.at, range))
      if (!dated) return false
      if (company && !j.company.toLowerCase().includes(company)) return false
      if (keyword && !`${j.role} ${j.notes}`.toLowerCase().includes(keyword)) return false
      if (applied.hiddenStatuses.includes(j.status)) return false
      if (applied.hiddenResumes.includes(resumesById[j.resumeId] ? j.resumeId : NO_RESUME)) return false
      if (applied.salary === 'with' && !j.salary) return false
      return true
    })
  }, [jobs, applied, range.from, range.to, resumesById]) // eslint-disable-line react-hooks/exhaustive-deps

  const total = matched.length
  const stageCounts = STATUSES.map((s) => ({ ...s, count: matched.filter((j) => j.status === s.id).length }))
  const maxCount = Math.max(1, ...stageCounts.map((s) => s.count))
  const roundCounts = ROUNDS.map((round) => ({ round, count: matched.filter((j) => j.status === 'inprogress' && j.round === round).length }))

  const resumeRows = useMemo(() => {
    const groups = new Map()
    for (const j of matched) {
      const key = resumesById[j.resumeId] ? j.resumeId : NO_RESUME
      groups.set(key, [...(groups.get(key) || []), j])
    }
    return [...groups].map(([key, list]) => {
      const appliedJobs = list.filter(hasApplied)
      const reached = appliedJobs.map(reachedStages)
      const interviews = list.filter((j) => reachedStages(j).has('interview')).length
      const offers = list.filter((j) => reachedStages(j).has('offer')).length
      const responded = reached.filter((r) => RESPONDED_STAGES.some((s) => r.has(s))).length
      return {
        key,
        name: key === NO_RESUME ? 'No resume' : resumesById[key].name,
        applied: appliedJobs.length,
        interviews,
        offers,
        rate: appliedJobs.length ? pct(responded, appliedJobs.length) : '—',
      }
    }).sort((a, b) => b.applied - a.applied)
  }, [matched, resumesById])

  const rows = useMemo(() => {
    const list = matched.map((j) => ({
      id: j.id,
      company: j.company,
      role: j.role,
      resume: resumeName(resumeKey(j)) === 'No resume' ? '—' : resumeName(resumeKey(j)),
      dateApplied: j.dateApplied,
      status: statusLabel(j),
      statusId: j.status,
      days: daysBetween(j.dateApplied, todayKey()),
      salary: j.salary || '—',
    }))
    const dir = sort.dir === 'asc' ? 1 : -1
    return list.sort((a, b) => {
      const x = a[sort.key]
      const y = b[sort.key]
      return (typeof x === 'number' ? x - y : String(x).localeCompare(String(y), undefined, { sensitivity: 'base' })) * dir
    })
  }, [matched, sort, resumesById]) // eslint-disable-line react-hooks/exhaustive-deps

  const resumeChips = [...resumes.map((r) => ({ key: r.id, name: r.name })), { key: NO_RESUME, name: 'No resume' }]

  const subtitle = `${presetLabel(applied.preset)} · ${fmtRange(range)} · ${total} job${total === 1 ? '' : 's'} match${total === 1 ? 'es' : ''} your filters`

  const setPreset = (preset) => setDraft((d) => {
    if (preset === 'custom' && !d.from) {
      const r = rangeFor(d.preset, d)
      return { ...d, preset, from: r.from, to: r.to }
    }
    return { ...d, preset }
  })

  const describeFilters = () => [
    `Date range: ${presetLabel(applied.preset)} (${fmtRange(range)})`,
    `Company: ${applied.company.trim() || 'Any'}`,
    `Role / keyword: ${applied.keyword.trim() || 'Any'}`,
    `Status: ${applied.hiddenStatuses.length ? STATUSES.filter((s) => !applied.hiddenStatuses.includes(s.id)).map((s) => s.title).join(', ') || 'None' : 'All'}`,
    `Resume used: ${applied.hiddenResumes.length ? resumeChips.filter((r) => !applied.hiddenResumes.includes(r.key)).map((r) => r.name).join(', ') || 'None' : 'All'}`,
    `Salary: ${applied.salary === 'with' ? 'Only with salary' : 'All jobs'}`,
  ]

  const onExport = async () => {
    setExporting(true)
    try {
      await exportReportPdf({
        subtitle,
        generated: fmtDateTime(Date.now()),
        filters: describeFilters(),
        summary: stageCounts.map((s) => ({ title: s.title, count: s.count, pct: pct(s.count, total) })),
        total,
        rounds: roundCounts,
        resumes: resumeRows,
        jobs: rows.map((r) => ({ ...r, date: fmtDay(r.dateApplied) })),
        fileName: `Job_Tracker_Report_${range.from}_${range.to}.pdf`,
      })
      toast('Report PDF downloaded')
    } catch (e) {
      toast(`Could not create the PDF: ${e.message}`, 'error')
    } finally {
      setExporting(false)
    }
  }

  const sortBy = (key) => setSort((s) => ({ key, dir: s.key === key && s.dir === 'asc' ? 'desc' : 'asc' }))

  return (
    <div className="min-h-dvh">
      <header className="glass sticky top-0 z-30 flex flex-wrap items-center gap-3 border-x-0 border-t-0 px-4 py-3 lg:px-6">
        <button className="btn" onClick={() => navigate('/')}><ChevronLeft size={16} aria-hidden="true" />Back to Board</button>
        <div className="min-w-0 flex-1">
          <h1 className="text-[28px] font-bold leading-tight tracking-tight lg:text-[34px]">Report</h1>
          <p className="muted text-sm" data-testid="report-subtitle">{subtitle}</p>
        </div>
        <button className="btn btn-primary" onClick={onExport} disabled={exporting || !ready}>
          {exporting ? <LoaderCircle size={15} className="animate-spin" aria-hidden="true" /> : <FileDown size={15} aria-hidden="true" />}Export PDF
        </button>
      </header>

      <main className="space-y-4 p-4 lg:px-6">
        <Panel title="Filters">
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <div>
              <label htmlFor="f-range" className="mb-1.5 block text-xs font-semibold">Date Range</label>
              <select id="f-range" className="field" value={draft.preset} onChange={(e) => setPreset(e.target.value)}>
                {PRESETS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
              </select>
              <p className="muted mt-1.5 px-1 text-xs" data-testid="draft-range">{fmtRange(draftRange, { weekday: true })}</p>
              {draft.preset === 'custom' && (
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <label className="text-xs">From
                    <input type="date" className="field mt-1" value={draft.from} max={draft.to || undefined} onChange={(e) => setDraft((d) => ({ ...d, from: e.target.value }))} />
                  </label>
                  <label className="text-xs">To
                    <input type="date" className="field mt-1" value={draft.to} min={draft.from || undefined} onChange={(e) => setDraft((d) => ({ ...d, to: e.target.value }))} />
                  </label>
                </div>
              )}
            </div>
            <div>
              <label htmlFor="f-company" className="mb-1.5 block text-xs font-semibold">Company</label>
              <input id="f-company" type="search" className="field" placeholder="Any company" value={draft.company} onChange={(e) => setDraft((d) => ({ ...d, company: e.target.value }))} />
            </div>
            <div>
              <label htmlFor="f-keyword" className="mb-1.5 block text-xs font-semibold">Role / Keyword</label>
              <input id="f-keyword" type="search" className="field" placeholder="e.g. SDET, Playwright, QA Lead" value={draft.keyword} onChange={(e) => setDraft((d) => ({ ...d, keyword: e.target.value }))} />
            </div>
            <div>
              <p className="mb-1.5 text-xs font-semibold">Salary Mentioned</p>
              <Segmented label="Salary mentioned" value={draft.salary} onChange={(salary) => setDraft((d) => ({ ...d, salary }))}
                options={[{ value: 'all', label: 'All jobs' }, { value: 'with', label: 'Only with salary' }]} />
            </div>
          </div>

          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <div>
              <p className="mb-1.5 text-xs font-semibold">Status</p>
              <div className="flex flex-wrap gap-1.5">
                {STATUSES.map((s) => (
                  <button key={s.id} type="button" className="chip px-3 py-1" aria-pressed={!draft.hiddenStatuses.includes(s.id)}
                    onClick={() => setDraft((d) => ({ ...d, hiddenStatuses: toggle(d.hiddenStatuses, s.id) }))}>
                    <span className="h-2 w-2 rounded-full ring-1 ring-white/80" style={{ background: s.color }} aria-hidden="true" />{s.title}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <p className="mb-1.5 text-xs font-semibold">Resume Used</p>
              <div className="flex flex-wrap gap-1.5">
                {resumeChips.map((r) => (
                  <button key={r.key} type="button" className="chip px-3 py-1" aria-pressed={!draft.hiddenResumes.includes(r.key)}
                    onClick={() => setDraft((d) => ({ ...d, hiddenResumes: toggle(d.hiddenResumes, r.key) }))}>
                    {r.name}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
            {dirty && <span className="muted mr-auto text-xs">Filters changed. Press Apply Filters to update the report.</span>}
            <button className="btn" onClick={() => { setDraft(DEFAULTS); setApplied(DEFAULTS) }}><RotateCcw size={14} aria-hidden="true" />Reset</button>
            <button className="btn btn-primary" onClick={() => setApplied(draft)} disabled={!dirty}>Apply Filters</button>
          </div>
        </Panel>

        <div className="grid gap-4 lg:grid-cols-2">
          <Panel title="Summary">
            <table className="data-table w-full text-sm" data-testid="summary-table">
              <thead><tr><th>Stage</th><th className="text-right">Count</th><th className="text-right">% of Total</th></tr></thead>
              <tbody>
                {stageCounts.map((s) => (
                  <tr key={s.id}>
                    <td><span className="mr-2 inline-block h-2 w-2 rounded-full" style={{ background: s.color }} aria-hidden="true" />{s.title}</td>
                    <td className="text-right tabular-nums">{s.count}</td>
                    <td className="text-right tabular-nums">{pct(s.count, total)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot><tr><td>Total</td><td className="text-right tabular-nums">{total}</td><td className="text-right tabular-nums">{total ? '100%' : '0%'}</td></tr></tfoot>
            </table>
          </Panel>

          <Panel title="Jobs by Stage">
            <ul className="space-y-3" aria-label="Jobs by stage">
              {stageCounts.map((s) => (
                <li key={s.id} className="grid grid-cols-[84px_1fr] items-center gap-3 text-sm">
                  <span>{s.title}</span>
                  <div className="flex items-center gap-2">
                    <div className="h-5 rounded-full transition-[width] duration-500"
                      style={{ width: `${(s.count / maxCount) * 85}%`, minWidth: s.count ? 8 : 0, background: `linear-gradient(90deg, ${s.color}b3, ${s.color})`, boxShadow: s.count ? `0 0 14px -3px ${s.color}` : 'none' }} />
                    <span className="font-semibold tabular-nums">{s.count}</span>
                  </div>
                </li>
              ))}
            </ul>
          </Panel>
        </div>

        <Panel title="In Progress by Round">
          <table className="data-table w-full max-w-lg text-sm" data-testid="round-table">
            <thead><tr><th>Round</th><th className="text-right">Count</th></tr></thead>
            <tbody>
              {roundCounts.map((r) => (
                <tr key={r.round}>
                  <td>{r.round}</td>
                  <td className="text-right tabular-nums">{r.count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>

        <Panel title="Resume Performance">
          {resumeRows.length ? (
            <div className="overflow-x-auto">
              <table className="data-table w-full text-sm">
                <thead><tr><th>Resume</th><th className="text-right">Applied</th><th className="text-right">Interviews</th><th className="text-right">Offers</th><th className="text-right">Interview Rate</th></tr></thead>
                <tbody>
                  {resumeRows.map((r) => (
                    <tr key={r.key}><td>{r.name}</td><td className="text-right tabular-nums">{r.applied}</td><td className="text-right tabular-nums">{r.interviews}</td><td className="text-right tabular-nums">{r.offers}</td><td className="text-right tabular-nums">{r.rate}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="muted text-sm">No jobs match your filters.</p>}
        </Panel>

        <Panel title="Job Details">
          {rows.length ? (
            <div className="overflow-x-auto">
              <table className="data-table w-full text-sm" data-testid="details-table">
                <thead>
                  <tr>
                    {COLUMNS.map((c) => (
                      <th key={c.key} aria-sort={sort.key === c.key ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
                        <button className="inline-flex items-center gap-1 hover:text-[var(--text)]" onClick={() => sortBy(c.key)}>
                          {c.label}
                          {sort.key === c.key && (sort.dir === 'asc' ? <ArrowUp size={12} aria-hidden="true" /> : <ArrowDown size={12} aria-hidden="true" />)}
                        </button>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id}>
                      <td className="font-medium">{r.company}</td>
                      <td>{r.role}</td>
                      <td>{r.resume}</td>
                      <td className="whitespace-nowrap">{fmtDay(r.dateApplied)}</td>
                      <td className="whitespace-nowrap"><span className="mr-1.5 inline-block h-2 w-2 rounded-full" style={{ background: STATUS[r.statusId].color }} aria-hidden="true" />{r.status}</td>
                      <td className="whitespace-nowrap tabular-nums" title={agoLabel(r.dateApplied)}>{r.days}</td>
                      <td className="whitespace-nowrap">{r.salary}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="muted text-sm">No jobs match your filters.</p>}
        </Panel>
      </main>
    </div>
  )
}
