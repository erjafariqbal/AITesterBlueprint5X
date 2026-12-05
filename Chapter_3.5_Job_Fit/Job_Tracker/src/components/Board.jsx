import { useMemo, useState } from 'react'
import { DndContext, DragOverlay, MouseSensor, TouchSensor, pointerWithin, useDraggable, useDroppable, useSensor, useSensors } from '@dnd-kit/core'
import { AnimatePresence, motion } from 'framer-motion'
import { Inbox, Plus } from 'lucide-react'
import { useData } from '../store'
import { STATUSES } from '../lib/jobs'
import JobCard from './JobCard'

const byDate = (sort) => (a, b) => {
  const diff = b.dateApplied.localeCompare(a.dateApplied) || b.createdAt - a.createdAt
  return sort === 'newest' ? diff : -diff
}

function DraggableCard({ job, dimmed, onEdit, onFollowUp }) {
  const { setNodeRef, listeners } = useDraggable({ id: job.id })
  return (
    <motion.div ref={setNodeRef} {...listeners} layout
      initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: dimmed ? 0.35 : 1, scale: 1 }} exit={{ opacity: 0, scale: 0.96 }}
      whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}
      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
      onDoubleClick={() => onEdit(job)} className="cursor-grab touch-manipulation select-none active:cursor-grabbing">
      <JobCard job={job} onEdit={onEdit} onFollowUp={onFollowUp} />
    </motion.div>
  )
}

function Column({ status, jobs, draggingId, onAdd, onEdit, onFollowUp }) {
  const { setNodeRef, isOver } = useDroppable({ id: status.id })
  const c = status.color
  return (
    <section ref={setNodeRef} data-column={status.id} aria-label={`${status.title}: ${jobs.length} jobs`}
      className="glass flex w-[272px] shrink-0 flex-col overflow-hidden rounded-[24px] transition-shadow duration-200 xl:w-auto xl:min-w-[188px] xl:flex-1"
      style={isOver ? { boxShadow: `0 0 0 2px ${c}, 0 0 40px -6px ${c}` } : undefined}>
      <header className="flex items-center gap-2 px-4 pb-2.5 pt-3 xl:gap-1.5 xl:px-3.5" style={{ background: `radial-gradient(130% 160% at 0% 0%, ${c}40, transparent 65%)` }}>
        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: c, boxShadow: `0 0 10px ${c}` }} aria-hidden="true" />
        <h2 className="truncate text-[15px] font-semibold xl:text-[14px]">{status.title}</h2>
        <span data-testid="count" className="rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums"
          style={{ background: `${c}30`, border: `1px solid ${c}60` }}>{jobs.length}</span>
        <button className="ml-auto grid h-7 w-7 shrink-0 place-items-center rounded-full xl:h-6 xl:w-6 hover:bg-black/5 dark:hover:bg-white/10"
          aria-label={`Add job to ${status.title}`} onClick={() => onAdd(status.id)}>
          <Plus size={16} aria-hidden="true" />
        </button>
      </header>
      <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto px-2.5 pb-3 pt-1">
        <AnimatePresence initial={false}>
          {jobs.map((job) => (
            <DraggableCard key={job.id} job={job} dimmed={draggingId === job.id} onEdit={onEdit} onFollowUp={onFollowUp} />
          ))}
        </AnimatePresence>
        {!jobs.length && (
          <div className="muted flex flex-col items-center gap-2 py-10 text-sm">
            <Inbox size={22} strokeWidth={1.5} aria-hidden="true" />Drop jobs here
          </div>
        )}
      </div>
    </section>
  )
}

export default function Board({ jobs, sort, onAdd, onEdit, onFollowUp }) {
  const { moveJob } = useData()
  const [activeId, setActiveId] = useState(null)
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
  )
  const sorted = useMemo(() => [...jobs].sort(byDate(sort)), [jobs, sort])
  const active = jobs.find((j) => j.id === activeId)

  return (
    <DndContext sensors={sensors} collisionDetection={pointerWithin}
      onDragStart={({ active: a }) => setActiveId(a.id)}
      onDragCancel={() => setActiveId(null)}
      onDragEnd={({ active: a, over }) => {
        setActiveId(null)
        if (over) moveJob(a.id, over.id)
      }}>
      <div className="flex min-h-[440px] flex-1 gap-3 overflow-x-auto pb-1">
        {STATUSES.map((s) => (
          <Column key={s.id} status={s} jobs={sorted.filter((j) => j.status === s.id)} draggingId={activeId}
            onAdd={onAdd} onEdit={onEdit} onFollowUp={onFollowUp} />
        ))}
      </div>
      <DragOverlay dropAnimation={null}>
        {active && <div className="rotate-[2.5deg] scale-[1.04]"><JobCard job={active} lifted /></div>}
      </DragOverlay>
    </DndContext>
  )
}
