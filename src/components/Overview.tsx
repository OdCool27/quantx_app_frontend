import { useEffect, useMemo, useState } from 'react'
import {
  Activity,
  AlertOctagon,
  ArrowDownRight,
  ArrowUpRight,
  Building,
  FileCheck,
  Percent,
  RefreshCw,
  Sparkles,
  Wallet,
} from 'lucide-react'
import { api, formatCurrency, formatDateTime, formatNumber, getCurrentReportingFilter, REPORTING_MONTH_OPTIONS, titleCase } from '../api'
import type { DashboardSummary, SessionUser, TaxComparisonResponse } from '../types'
import TaxComparisonChart from './TaxComparisonChart'

type OverviewProps = {
  user: SessionUser
  onNavigate: (section: string) => void
}

export default function Overview({ user, onNavigate }: OverviewProps) {
  const [periodView, setPeriodView] = useState<'monthly' | 'quarterly' | 'overall'>('quarterly')
  const [periodValue, setPeriodValue] = useState<number | undefined>(undefined)
  const [summary, setSummary] = useState<DashboardSummary | null>(null)
  const [comparison, setComparison] = useState<TaxComparisonResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')

  const filter = useMemo(
    () => getCurrentReportingFilter(periodView, periodValue),
    [periodView, periodValue],
  )

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError('')

    void Promise.all([
      api.getDashboardSummary(filter),
      api.getTaxComparison(filter),
    ]).then(([summaryResponse, comparisonResponse]) => {
      if (!cancelled) {
        setSummary(summaryResponse)
        setComparison(comparisonResponse)
      }
    }).catch((requestError) => {
      if (!cancelled) {
        setError(requestError instanceof Error ? requestError.message : 'Unable to load overview data.')
      }
    }).finally(() => {
      if (!cancelled) {
        setLoading(false)
      }
    })

    return () => {
      cancelled = true
    }
  }, [filter])

  async function handleRefreshAnalysis() {
    setRefreshing(true)
    try {
      const nextSummary = await api.triggerAiAnalysis(filter)
      setSummary(nextSummary)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to refresh analysis.')
    } finally {
      setRefreshing(false)
    }
  }

  if (loading && !summary) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 py-24">
        <RefreshCw className="h-8 w-8 animate-spin text-blue-500" />
        <span className="font-mono text-xs font-semibold text-slate-500">Calculating live dashboard metrics...</span>
      </div>
    )
  }

  const upcomingPeriodOptions = periodView === 'monthly'
    ? [
      { label: 'Current month', value: undefined },
      ...REPORTING_MONTH_OPTIONS,
    ]
    : periodView === 'quarterly'
      ? [
        { label: 'Current quarter', value: undefined },
        { label: 'Q1', value: 1 },
        { label: 'Q2', value: 2 },
        { label: 'Q3', value: 3 },
        { label: 'Q4', value: 4 },
      ]
      : [{ label: 'Overall', value: undefined }]

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold text-slate-800">Command Center Overview</h2>
          <p className="text-xs font-medium text-slate-500">
            Live portfolio, GCT exposure, and compliance readiness from the backend workspace.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1 shadow-xs">
            {(['monthly', 'quarterly', 'overall'] as const).map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => {
                  setPeriodView(option)
                  setPeriodValue(undefined)
                }}
                className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition ${
                  periodView === option ? 'bg-slate-900 text-white' : 'text-slate-500 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                {titleCase(option)}
              </button>
            ))}
          </div>
          <select
            value={periodValue ?? ''}
            onChange={(event) => setPeriodValue(event.target.value ? Number(event.target.value) : undefined)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700"
          >
            {upcomingPeriodOptions.map((option) => (
              <option key={option.label} value={option.value ?? ''}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4">
          <div className="flex items-start gap-3">
            <AlertOctagon className="mt-0.5 h-5 w-5 flex-shrink-0 text-rose-600" />
            <div>
              <h4 className="text-xs font-bold text-rose-800">Section Synchronization Failed</h4>
              <p className="mt-1 text-xs text-rose-600">{error}</p>
            </div>
          </div>
        </div>
      ) : null}

      {summary ? (
        <>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-900 p-6 text-white shadow-md">
              <div className="absolute right-0 top-0 h-40 w-40 translate-x-12 -translate-y-12 rounded-full bg-blue-500/10 blur-xl" />
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Current Net GCT Position</span>
                <span className="rounded-full border border-blue-500/30 bg-blue-500/20 px-2 py-0.5 text-[9px] font-bold text-blue-400">
                  {summary.selectedPeriodLabel}
                </span>
              </div>
              <div className="mt-5">
                <span className="font-mono text-xs text-slate-400">Net GCT J$</span>
                <h3 className="mt-1 text-3xl font-bold tracking-tight">{formatNumber(summary.netTax)}</h3>
                <p className="mt-1 text-[10px] text-slate-400">Output GCT minus input GCT before any credit is applied.</p>
              </div>
              <div className="mt-6 flex gap-4 border-t border-slate-800 pt-4 text-xs">
                <div className="flex-1">
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">Output GCT</span>
                  <span className="mt-0.5 block font-mono font-semibold text-white">{formatCurrency(summary.outputTax)}</span>
                </div>
                <div className="w-px bg-slate-800" />
                <div className="flex-1">
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">Input GCT</span>
                  <span className="mt-0.5 block font-mono font-semibold text-blue-400">{formatCurrency(summary.inputTax)}</span>
                </div>
              </div>
            </div>

            <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-2">
              <div>
                <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-3">
                  <div className="flex items-center gap-2">
                    <div className="flex h-7 w-7 items-center justify-center rounded bg-blue-50 text-blue-600">
                      <Sparkles className="h-4 w-4" />
                    </div>
                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800">AI Trend Analysis</h4>
                      <p className="text-[10px] font-medium text-slate-400">Generated from live dashboard data</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleRefreshAnalysis()}
                    disabled={refreshing}
                    className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-60"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin text-blue-600' : 'text-slate-400'}`} />
                    <span>{refreshing ? 'Refreshing...' : 'Refresh Analysis'}</span>
                  </button>
                </div>
                <p className="text-xs font-medium leading-relaxed text-slate-600">{summary.analysisSummary}</p>
              </div>
              <div className="mt-4 rounded-lg border border-slate-150 bg-slate-50 p-2.5 text-[11px] text-slate-500">
                <span className="font-semibold text-slate-700">{titleCase(summary.trendDirection)} trend.</span>{' '}
                Last refreshed {formatDateTime(summary.analysisUpdatedAt)}.
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Income</span>
                <div className="flex h-6 w-6 items-center justify-center rounded-full bg-blue-50 text-blue-600">
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </div>
              </div>
              <h3 className="mt-2 text-xl font-bold text-slate-800">{formatCurrency(summary.currentIncome)}</h3>
              <span className="mt-1 inline-flex items-center gap-0.5 text-[10px] font-bold text-blue-600">
                <ArrowUpRight className="h-3 w-3" />
                {formatCurrency(summary.incomeDelta)} vs {summary.comparisonPeriodLabel}
              </span>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Expenses</span>
                <div className="flex h-6 w-6 items-center justify-center rounded-full bg-rose-50 text-rose-600">
                  <ArrowDownRight className="h-3.5 w-3.5" />
                </div>
              </div>
              <h3 className="mt-2 text-xl font-bold text-slate-800">{formatCurrency(summary.currentExpense)}</h3>
              <span className="mt-1 inline-flex items-center gap-0.5 text-[10px] font-bold text-rose-600">
                <ArrowDownRight className="h-3 w-3" />
                {formatCurrency(summary.expenseDelta)} vs {summary.comparisonPeriodLabel}
              </span>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Human Reviewed</span>
                <div className="flex h-6 w-6 items-center justify-center rounded-full bg-indigo-50 text-indigo-600">
                  <FileCheck className="h-3.5 w-3.5" />
                </div>
              </div>
              <h3 className="mt-2 text-xl font-bold text-slate-800">{summary.humanReviewedRecords}</h3>
              <span className="mt-1 block text-[10px] font-semibold text-slate-500">Resolved by operators</span>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Exemptions Applied</span>
                <div className="flex h-6 w-6 items-center justify-center rounded-full bg-amber-50 text-amber-600">
                  <Percent className="h-3.5 w-3.5" />
                </div>
              </div>
              <h3 className="mt-2 text-xl font-bold text-slate-800">{summary.exemptedRecords}</h3>
              <span className="mt-1 block text-[10px] font-semibold text-slate-500">Certificate-backed records</span>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-2">
              <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800">Tax Engine Comparison</h4>
                  <p className="text-[10px] text-slate-400">Period-aware Output GCT, Input GCT, and Net GCT Before Credit.</p>
                </div>
                <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">{summary.selectedPeriodLabel}</span>
              </div>
              {comparison ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Credit Applied</p>
                      <p className="mt-1 font-mono font-semibold text-slate-800">{formatCurrency(comparison.summary.creditApplied)}</p>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Final GCT Payable</p>
                      <p className="mt-1 font-mono font-semibold text-slate-800">{formatCurrency(comparison.summary.finalGctPayable)}</p>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Credit Carried Forward</p>
                      <p className="mt-1 font-mono font-semibold text-slate-800">{formatCurrency(comparison.summary.creditCarriedForward)}</p>
                    </div>
                  </div>
                  <TaxComparisonChart data={comparison} />
                  <div className="rounded-lg border border-slate-150 bg-slate-50 p-3 text-[11px] text-slate-500">
                    {comparison.selectedPeriodLabel} chart for reporting year {comparison.reportingYear}. Data uses invoice date first and created-date fallback when invoice date is missing.
                  </div>
                </div>
              ) : (
                <div className="rounded-lg border border-slate-100 bg-slate-50 p-4 text-xs text-slate-500">
                  No chart data is available for the current reporting filter.
                </div>
              )}
            </div>

            <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div>
                <h4 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-800">Quick Actions</h4>
                <div className="grid grid-cols-2 gap-2 text-xs font-semibold">
                  <button type="button" onClick={() => onNavigate('CloudStack')} className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-slate-700 transition hover:border-blue-500 hover:bg-white">
                    <Wallet className="mx-auto mb-1 h-4 w-4 text-slate-400" />
                    Ingest Files
                  </button>
                  <button type="button" onClick={() => onNavigate('Review Queue')} className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-slate-700 transition hover:border-blue-500 hover:bg-white">
                    <FileCheck className="mx-auto mb-1 h-4 w-4 text-slate-400" />
                    Resolve Reviews
                  </button>
                  <button type="button" onClick={() => onNavigate('TaxFlow')} className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-slate-700 transition hover:border-blue-500 hover:bg-white">
                    <Percent className="mx-auto mb-1 h-4 w-4 text-slate-400" />
                    Open Tax Engine
                  </button>
                  <button type="button" onClick={() => onNavigate('Profile')} className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-slate-700 transition hover:border-blue-500 hover:bg-white">
                    <Activity className="mx-auto mb-1 h-4 w-4 text-slate-400" />
                    Profile
                  </button>
                </div>
              </div>

              <div className="mt-4 border-t border-slate-100 pt-3">
                <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">Workspace Identity</span>
                <div className="mt-2 rounded-lg border border-slate-150 bg-slate-50 p-3 text-xs">
                  <p className="font-bold text-slate-800">{user.fullName}</p>
                  <p className="mt-0.5 text-slate-500">{user.businessName || 'Global workspace'}</p>
                  <p className="mt-1 text-[10px] text-slate-400">{titleCase(user.role)} access</p>
                </div>
              </div>
            </div>
          </div>

          {(user.role === 'SUPER_ADMIN' || user.role === 'ADMIN') ? (
            <div className="rounded-2xl border border-slate-200 bg-blue-50/30 p-5 shadow-xs">
              <div className="mb-3 flex items-center gap-2 border-b border-slate-150 pb-2">
                <Activity className="h-4.5 w-4.5 text-blue-600" />
                <span className="text-xs font-bold uppercase tracking-wider text-blue-950">Admin Insight Panel</span>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 text-xs">
                <div className="flex items-center gap-3 rounded-lg border border-slate-150 bg-white p-3">
                  <Building className="h-8 w-8 rounded bg-sky-50 p-1.5 text-sky-500/80" />
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Tenant Ecosystem</p>
                    <p className="mt-0.5 font-bold text-slate-800">{summary.activeBusinesses} active businesses</p>
                  </div>
                </div>
                <div className="flex items-center gap-3 rounded-lg border border-slate-150 bg-white p-3">
                  <FileCheck className="h-8 w-8 rounded bg-amber-50 p-1.5 text-amber-500/80" />
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Human Reviewed</p>
                    <p className="mt-0.5 font-bold text-slate-800">{summary.humanReviewedRecords} certified records</p>
                  </div>
                </div>
                <div className="flex items-center gap-3 rounded-lg border border-slate-150 bg-white p-3">
                  <RefreshCw className="h-8 w-8 rounded bg-blue-50 p-1.5 text-blue-500/80" />
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Documents Processed</p>
                    <p className="mt-0.5 font-bold text-slate-800">{summary.totalDocuments} active assets</p>
                  </div>
                </div>
              </div>
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  )
}
