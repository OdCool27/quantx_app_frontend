import { formatCurrency } from '../api'
import type { TaxComparisonResponse } from '../types'

type TaxComparisonChartProps = {
  data: TaxComparisonResponse
}

const CHART_HEIGHT = 260
const CHART_WIDTH = 760
const PADDING = { top: 16, right: 16, bottom: 56, left: 72 }

export default function TaxComparisonChart({ data }: TaxComparisonChartProps) {
  const series = [
    { key: 'outputGct', label: 'Output GCT', color: '#2563eb' },
    { key: 'inputGct', label: 'Input GCT', color: '#f97316' },
    { key: 'netGctBeforeCredit', label: 'Net GCT Before Credit', color: '#0f172a' },
  ] as const

  const values = data.buckets.flatMap((bucket) => [
    bucket.outputGct,
    bucket.inputGct,
    bucket.netGctBeforeCredit,
  ])
  const maxValue = Math.max(...values, 0)
  const minValue = Math.min(...values, 0)
  const range = Math.max(1, maxValue - minValue)
  const plotHeight = CHART_HEIGHT - PADDING.top - PADDING.bottom
  const plotWidth = CHART_WIDTH - PADDING.left - PADDING.right
  const zeroY = PADDING.top + ((maxValue / range) * plotHeight)
  const bucketWidth = plotWidth / Math.max(1, data.buckets.length)
  const innerGroupWidth = Math.max(24, bucketWidth - 20)
  const barWidth = innerGroupWidth / series.length

  function valueToY(value: number) {
    return PADDING.top + ((maxValue - value) / range) * plotHeight
  }

  const yTicks = Array.from({ length: 5 }, (_, index) => {
    const ratio = index / 4
    return maxValue - (range * ratio)
  })

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        {series.map((entry) => (
          <div key={entry.key} className="flex items-center gap-2 text-[11px] font-semibold text-slate-600">
            <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ backgroundColor: entry.color }} />
            <span>{entry.label}</span>
          </div>
        ))}
      </div>

      <div className="overflow-x-auto">
        <svg
          viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
          className="min-w-[44rem]"
          role="img"
          aria-label={`Tax comparison chart for ${data.selectedPeriodLabel}`}
        >
          {yTicks.map((value) => {
            const y = valueToY(value)
            return (
              <g key={value}>
                <line x1={PADDING.left} x2={CHART_WIDTH - PADDING.right} y1={y} y2={y} stroke="#e2e8f0" strokeDasharray="4 4" />
                <text x={PADDING.left - 10} y={y + 4} textAnchor="end" className="fill-slate-400 text-[10px] font-semibold">
                  {formatCurrency(value)}
                </text>
              </g>
            )
          })}

          <line x1={PADDING.left} x2={CHART_WIDTH - PADDING.right} y1={zeroY} y2={zeroY} stroke="#94a3b8" />

          {data.buckets.map((bucket, bucketIndex) => {
            const groupX = PADDING.left + (bucketIndex * bucketWidth) + ((bucketWidth - innerGroupWidth) / 2)
            return (
              <g key={bucket.bucketKey}>
                {series.map((entry, entryIndex) => {
                  const value = bucket[entry.key]
                  const barX = groupX + (entryIndex * barWidth)
                  const y = value >= 0 ? valueToY(value) : zeroY
                  const height = Math.max(2, Math.abs(zeroY - valueToY(value)))
                  return (
                    <g key={entry.key}>
                      <title>{`${bucket.bucketLabel}: ${entry.label} ${formatCurrency(value)}`}</title>
                      <rect
                        x={barX}
                        y={y}
                        width={Math.max(10, barWidth - 4)}
                        height={height}
                        rx={4}
                        fill={entry.color}
                        opacity={entry.key === 'netGctBeforeCredit' ? 0.95 : 0.88}
                      />
                    </g>
                  )
                })}
                <text
                  x={groupX + (innerGroupWidth / 2)}
                  y={CHART_HEIGHT - 22}
                  textAnchor="middle"
                  className="fill-slate-500 text-[10px] font-semibold"
                >
                  {bucket.bucketLabel}
                </text>
              </g>
            )
          })}
        </svg>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-slate-50">
        <table className="w-full text-left text-[11px]">
          <thead className="border-b border-slate-200 text-slate-500">
            <tr>
              <th className="px-3 py-2 font-bold uppercase tracking-wider">Bucket</th>
              <th className="px-3 py-2 font-bold uppercase tracking-wider">Output GCT</th>
              <th className="px-3 py-2 font-bold uppercase tracking-wider">Input GCT</th>
              <th className="px-3 py-2 font-bold uppercase tracking-wider">Net GCT Before Credit</th>
            </tr>
          </thead>
          <tbody>
            {data.buckets.map((bucket) => (
              <tr key={bucket.bucketKey} className="border-b border-slate-100 last:border-b-0">
                <td className="px-3 py-2 font-semibold text-slate-700">{bucket.bucketLabel}</td>
                <td className="px-3 py-2 font-mono text-slate-700">{formatCurrency(bucket.outputGct)}</td>
                <td className="px-3 py-2 font-mono text-slate-700">{formatCurrency(bucket.inputGct)}</td>
                <td className="px-3 py-2 font-mono text-slate-700">{formatCurrency(bucket.netGctBeforeCredit)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
