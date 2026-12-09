import { createContext, useCallback, useContext, useEffect, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'

// ---------- 라우팅 (해시 기반, Pages 하위 경로 호환) ----------
export type Route = 'check' | 'result' | 'preview' | 'request' | 'inbox' | 'docs' | 'rules'
const ROUTES: Route[] = ['check', 'result', 'preview', 'request', 'inbox', 'docs', 'rules']

function parseHash(): Route {
  const h = window.location.hash.replace(/^#\/?/, '') as Route
  return ROUTES.includes(h) ? h : 'check'
}

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(parseHash)
  useEffect(() => {
    const on = () => {
      setRoute(parseHash())
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  return route
}

export function go(route: Route) {
  window.location.hash = `/${route}`
}

// ---------- 공통 요소 ----------
type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'success'
const VARIANT: Record<Variant, string> = {
  primary: 'bg-brand-600 text-white hover:bg-brand-700 disabled:bg-slate-300',
  secondary: 'bg-white text-brand-700 border border-brand-200 hover:bg-brand-50 disabled:text-slate-400 disabled:border-slate-200',
  ghost: 'text-brand-600 hover:bg-brand-50 disabled:text-slate-400',
  danger: 'bg-white text-red-700 border border-red-200 hover:bg-red-50',
  success: 'bg-emerald-600 text-white hover:bg-emerald-700',
}

export function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md' }) {
  const sz = size === 'sm' ? 'px-2.5 py-1 text-xs' : 'px-4 py-2 text-sm'
  return (
    <button
      className={`inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md font-medium transition-colors disabled:cursor-not-allowed ${sz} ${VARIANT[variant]} ${className}`}
      {...props}
    />
  )
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-lg border border-slate-200 bg-white ${className}`}>{children}</section>
}

export function CardHeader({ title, right }: { title: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
      <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
      {right}
    </div>
  )
}

export function SeverityBadge({ severity }: { severity: string }) {
  const cls = severity === '필수' ? 'bg-red-50 text-red-700 ring-red-200' : 'bg-amber-50 text-amber-800 ring-amber-200'
  return <span className={`inline-block whitespace-nowrap rounded px-1.5 py-0.5 text-xs font-medium ring-1 ring-inset ${cls}`}>{severity}</span>
}

export function JudgeBadge({ judge }: { judge: string }) {
  if (judge === '코드')
    return <span className="inline-block whitespace-nowrap rounded bg-slate-100 px-1.5 py-0.5 text-xs font-medium text-slate-700">코드</span>
  return (
    <span className="inline-block whitespace-nowrap rounded bg-violet-50 px-1.5 py-0.5 text-xs font-medium text-violet-700 ring-1 ring-inset ring-violet-200">
      AI 판정 (시연용)
    </span>
  )
}

export function StatusBadge({ ok, large }: { ok: boolean; large?: boolean }) {
  const sz = large ? 'px-3 py-1 text-sm' : 'px-2 py-0.5 text-xs'
  return ok ? (
    <span className={`inline-flex items-center gap-1 rounded-full bg-emerald-100 font-semibold text-emerald-800 ${sz}`}>● 검토 요청 가능</span>
  ) : (
    <span className={`inline-flex items-center gap-1 rounded-full bg-red-100 font-semibold text-red-800 ${sz}`}>● 보완 필요</span>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="px-4 py-10 text-center text-sm text-slate-500">{children}</div>
}

// ---------- 토스트 ----------
const ToastContext = createContext<(msg: string) => void>(() => {})

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<{ id: number; msg: string }[]>([])
  const push = useCallback((msg: string) => {
    const id = Date.now() + Math.random()
    setItems((xs) => [...xs, { id, msg }])
    setTimeout(() => setItems((xs) => xs.filter((x) => x.id !== id)), 3200)
  }, [])
  return (
    <ToastContext.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex flex-col items-center gap-2 px-4" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className="pointer-events-auto max-w-md rounded-md bg-slate-900 px-4 py-2.5 text-sm text-white shadow-lg">
            {t.msg}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

export const useToast = () => useContext(ToastContext)

// ---------- 지표 타일 ----------
type Tone = 'brand' | 'red' | 'amber' | 'green' | 'violet' | 'slate'
const TONE: Record<Tone, { box: string; value: string; icon: string }> = {
  brand: { box: 'bg-brand-50', value: 'text-brand-700', icon: 'bg-brand-600 text-white' },
  red: { box: 'bg-red-50', value: 'text-red-700', icon: 'bg-red-600 text-white' },
  amber: { box: 'bg-amber-50', value: 'text-amber-700', icon: 'bg-amber-500 text-white' },
  green: { box: 'bg-emerald-50', value: 'text-emerald-700', icon: 'bg-emerald-600 text-white' },
  violet: { box: 'bg-violet-50', value: 'text-violet-700', icon: 'bg-violet-600 text-white' },
  slate: { box: 'bg-slate-100', value: 'text-slate-700', icon: 'bg-slate-500 text-white' },
}

export function StatTile({ label, value, tone = 'slate', icon, sub }: { label: string; value: ReactNode; tone?: Tone; icon?: ReactNode; sub?: ReactNode }) {
  const t = TONE[tone]
  return (
    <div className={`flex items-center gap-3 rounded-lg px-4 py-3 ${t.box}`}>
      {icon && <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${t.icon}`}>{icon}</span>}
      <div className="min-w-0">
        <div className="text-xs font-medium text-slate-500">{label}</div>
        <div className={`text-xl font-bold leading-tight ${t.value}`}>{value}</div>
        {sub && <div className="truncate text-xs text-slate-500">{sub}</div>}
      </div>
    </div>
  )
}

// ---------- 진행 단계 ----------
const STEPS: { route: Route; label: string }[] = [
  { route: 'check', label: '문서 입력' },
  { route: 'result', label: '점검·수정' },
  { route: 'preview', label: '수정본 확인' },
  { route: 'request', label: '검토 요청' },
]

export function Stepper({ current, enabled = true }: { current: Route; enabled?: boolean }) {
  const idx = STEPS.findIndex((s) => s.route === current)
  return (
    <ol className="flex items-center gap-1 overflow-x-auto rounded-lg border border-slate-200 bg-white px-2 py-2 sm:gap-2 sm:px-3">
      {STEPS.map((s, i) => {
        const state = i < idx ? 'done' : i === idx ? 'now' : 'todo'
        const clickable = enabled && i !== idx && (i === 0 || state === 'done' || i <= idx + 1)
        const dot =
          state === 'done' ? 'bg-emerald-600 text-white' : state === 'now' ? 'bg-brand-600 text-white' : 'bg-slate-200 text-slate-500'
        const inner = (
          <span className="flex items-center gap-2 whitespace-nowrap">
            <span className={`grid h-6 w-6 place-items-center rounded-full text-xs font-bold ${dot}`}>{state === 'done' ? '✓' : i + 1}</span>
            <span className={`text-sm ${state === 'now' ? 'font-semibold text-slate-900' : 'text-slate-500'}`}>{s.label}</span>
          </span>
        )
        return (
          <li key={s.route} className="flex items-center gap-1 sm:gap-2">
            {clickable ? (
              <a href={`#/${s.route}`} className="rounded px-1.5 py-1 hover:bg-slate-100">{inner}</a>
            ) : (
              <span className="px-1.5 py-1">{inner}</span>
            )}
            {i < STEPS.length - 1 && <span className={`h-px w-4 sm:w-8 ${i < idx ? 'bg-emerald-500' : 'bg-slate-300'}`} />}
          </li>
        )
      })}
    </ol>
  )
}
