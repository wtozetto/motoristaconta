import { formatBRL, formatKm, formatPercent } from '../lib/format'

interface MetricCardProps {
  label: string
  value: number | null
  kind: 'money' | 'km' | 'percent'
  tone?: 'profit' | 'expense' | 'negative' | 'neutral'
  trend?: number | null
  hint?: string
}

export function MetricCard({ label, value, kind, tone = 'neutral', trend, hint }: MetricCardProps) {
  const formatted =
    value === null
      ? '—'
      : kind === 'money'
        ? formatBRL(value)
        : kind === 'km'
          ? formatKm(value)
          : formatPercent(value)
  const toneClass =
    tone === 'profit'
      ? 'text-dourado'
      : tone === 'expense'
        ? 'text-gastos-escuro'
        : tone === 'negative'
          ? 'text-rose-600 dark:text-rose-400'
          : 'text-slate-900 dark:text-white'
  const hasTrend = trend !== undefined
  const trendLabel =
    trend === null
      ? 'sem base anterior'
      : trend === 0
        ? 'estável'
        : (trend ?? 0) > 0
          ? `alta de ${formatPercent(trend ?? 0)}`
          : `queda de ${formatPercent(Math.abs(trend ?? 0))}`
  const trendArrow = trend === null || trend === 0 ? '→' : (trend ?? 0) > 0 ? '↑' : '↓'
  const trendClass =
    trend === null || trend === 0
      ? 'text-slate-500'
      : (trend ?? 0) > 0
        ? 'text-verde'
        : 'text-rose-600 dark:text-rose-400'

  return (
    <article
      className={`surface-card min-w-0 rounded-2xl border p-4 sm:p-5 ${
        tone === 'expense'
          ? 'card-hover-gastos borda-gastos'
          : 'card-hover-dourado border-amber-200/60 dark:border-amber-900/30'
      }`}
      title={hint}
    >
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
        {label}
      </p>
      <p className={`mt-1 break-words text-xl font-bold tabular-nums sm:text-2xl ${toneClass}`}>{formatted}</p>
      {hasTrend ? (
        <p className={`mt-2 text-xs font-medium ${trendClass}`} aria-label={`Tendência: ${trendLabel}`}>
          <span aria-hidden="true">{trendArrow}</span> {trendLabel}
        </p>
      ) : null}
    </article>
  )
}
