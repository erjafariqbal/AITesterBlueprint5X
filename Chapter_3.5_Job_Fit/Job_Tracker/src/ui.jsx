import { createContext, useCallback, useContext, useEffect, useId, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Briefcase, ExternalLink, Link2, Mail } from 'lucide-react'
import { detectSource, safeUrl } from './lib/jobs'

const UiContext = createContext(null)
export const useUi = () => useContext(UiContext)

// Toasts and iOS-style alerts. ask() resolves with the value of the button the user picked.
export function UiProvider({ children }) {
  const [toasts, setToasts] = useState([])
  const [alert, setAlert] = useState(null)

  const toast = useCallback((message, tone = 'info') => {
    const id = crypto.randomUUID()
    setToasts((list) => [...list.slice(-2), { id, message, tone }])
    setTimeout(() => setToasts((list) => list.filter((t) => t.id !== id)), tone === 'error' ? 7000 : 4000)
  }, [])

  const ask = useCallback((options) => new Promise((resolve) => setAlert({ ...options, resolve })), [])
  const answer = useCallback((value) => {
    setAlert((current) => {
      current?.resolve(value)
      return null
    })
  }, [])

  return (
    <UiContext.Provider value={{ toast, ask }}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-6 z-[60] flex flex-col items-center gap-2 px-4">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div key={t.id} role={t.tone === 'error' ? 'alert' : 'status'} layout
              initial={{ opacity: 0, y: 16, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8 }}
              className={`glass-modal pointer-events-auto max-w-md rounded-full px-4 py-2.5 text-center text-sm font-medium ${t.tone === 'error' ? 'text-[var(--danger)]' : ''}`}>
              {t.message}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
      <AlertDialog alert={alert} onAnswer={answer} />
    </UiContext.Provider>
  )
}

function AlertDialog({ alert, onAnswer }) {
  const titleId = useId()
  const messageId = useId()
  const cancelValue = alert?.actions.find((a) => a.cancel)?.value ?? false

  useEffect(() => {
    if (!alert) return
    // Capture phase, so Escape closes only the alert and not the modal underneath.
    const onKey = (e) => {
      if (e.key !== 'Escape') return
      e.stopImmediatePropagation()
      onAnswer(cancelValue)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [alert, cancelValue, onAnswer])

  const sideBySide = alert?.actions.length === 2
  return (
    <AnimatePresence>
      {alert && (
        <motion.div className="fixed inset-0 z-50 flex items-center justify-center p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-black/35 backdrop-blur-[2px]" onClick={() => onAnswer(cancelValue)} />
          <motion.div role="alertdialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={messageId}
            className="glass-modal relative w-full max-w-[300px] overflow-hidden rounded-[24px] text-center"
            initial={{ scale: 1.08, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.96, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 420, damping: 30 }}>
            <div className="px-5 pb-4 pt-5">
              <h2 id={titleId} className="text-[17px] font-semibold">{alert.title}</h2>
              {alert.message && <p id={messageId} className="muted mt-1.5 text-[13px] leading-snug">{alert.message}</p>}
            </div>
            <div className={`grid border-t hairline ${sideBySide ? 'grid-cols-2' : ''}`}>
              {alert.actions.map((a, i) => (
                <button key={a.label} autoFocus={a.cancel} onClick={() => onAnswer(a.value)}
                  className={`px-3 py-3 text-[17px] hover:bg-black/5 dark:hover:bg-white/5 ${a.destructive ? 'text-[var(--danger)]' : 'text-[var(--blue)]'} ${a.cancel ? 'font-semibold' : ''} ${i > 0 ? (sideBySide ? 'border-l hairline' : 'border-t hairline') : ''}`}>
                  {a.label}
                </button>
              ))}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export function useMediaQuery(query) {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches)
  useEffect(() => {
    const mq = window.matchMedia(query)
    const onChange = () => setMatches(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [query])
  return matches
}

// Keeps the last non-empty value, so a closing modal can keep showing its content while it animates out.
export function useLastValue(value) {
  const ref = useRef(value)
  if (value != null) ref.current = value
  return ref.current
}

// Centered glass modal, or an iOS bottom sheet on tablet when sheetOnTablet is set.
export function Modal({ open, onClose, labelledBy, sheetOnTablet = false, wide = false, children }) {
  const tablet = useMediaQuery('(max-width: 1023px)')
  const sheet = sheetOnTablet && tablet

  useEffect(() => {
    if (!open) return
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  return (
    <AnimatePresence>
      {open && (
        <motion.div className={`fixed inset-0 z-40 flex justify-center ${sheet ? 'items-end' : 'items-center p-4'}`}
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-slate-900/25 backdrop-blur-md" onClick={onClose} />
          <motion.div role="dialog" aria-modal="true" aria-labelledby={labelledBy}
            className={`glass-modal relative flex w-full flex-col overflow-hidden ${sheet ? 'max-h-[92dvh] rounded-t-[28px] border-b-0' : `max-h-[90dvh] rounded-[28px] ${wide ? 'max-w-2xl' : 'max-w-lg'}`}`}
            initial={sheet ? { y: '100%' } : { opacity: 0, scale: 0.95 }}
            animate={sheet ? { y: 0 } : { opacity: 1, scale: 1 }}
            exit={sheet ? { y: '100%' } : { opacity: 0, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 380, damping: 34 }}>
            {sheet && <div className="mx-auto mt-2 h-1.5 w-10 shrink-0 rounded-full bg-slate-400/60" aria-hidden="true" />}
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

// iOS segmented control with a sliding selection.
export function Segmented({ options, value, onChange, label, small = false }) {
  const id = useId()
  return (
    <div role="radiogroup" aria-label={label} className="segmented inline-flex shrink-0 rounded-full p-0.5">
      {options.map((o) => {
        const active = o.value === value
        return (
          <button key={o.value} type="button" role="radio" aria-checked={active} onClick={() => onChange(o.value)}
            className={`relative rounded-full font-medium whitespace-nowrap ${small ? 'px-2.5 py-1 text-xs' : 'px-3 py-1.5 text-[13px]'} ${active ? '' : 'muted hover:text-[var(--text)]'}`}>
            {active && <motion.span layoutId={`seg-${id}`} className="seg-thumb absolute inset-0 rounded-full" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
            <span className="relative">{o.label}</span>
          </button>
        )
      })}
    </div>
  )
}

export const LinkedinIcon = ({ size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M4.98 3.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5ZM3 9h4v12H3V9Zm6 0h3.8v1.7h.05c.53-1 1.83-2.05 3.77-2.05 4.03 0 4.78 2.65 4.78 6.1V21h-4v-5.6c0-1.34-.03-3.06-1.86-3.06-1.87 0-2.15 1.46-2.15 2.96V21H9V9Z" />
  </svg>
)

export function SourceIcon({ source, size = 12 }) {
  if (source === 'Gmail') return <Mail size={size} aria-hidden="true" />
  if (source === 'Naukri') return <Briefcase size={size} aria-hidden="true" />
  if (source === 'LinkedIn') return <LinkedinIcon size={size} />
  return <Link2 size={size} aria-hidden="true" />
}

// Chip that opens the follow-up conversation in a new tab.
export function SourceChip({ link, children, ...rest }) {
  const source = detectSource(link)
  if (!source) return null
  return (
    <a href={safeUrl(link)} target="_blank" rel="noopener noreferrer" className="chip hover:brightness-95" {...rest}>
      <SourceIcon source={source} />
      {children ?? source}
      <ExternalLink size={10} aria-hidden="true" className="opacity-60" />
    </a>
  )
}
