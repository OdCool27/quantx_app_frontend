import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  Award,
  Building2,
  CheckCircle2,
  Download,
  Eye,
  FileSearch,
  FileSpreadsheet,
  FileText,
  Layers3,
  Percent,
  RefreshCw,
  Save,
  ShieldAlert,
  X,
} from 'lucide-react'
import {
  api,
  formatCurrency,
  formatDate,
  formatDateTime,
  getCurrentReportingFilter,
  REPORTING_MONTH_OPTIONS,
  saveBlobDownload,
  titleCase,
} from '../api'
import type {
  Business,
  BusinessGctProfile,
  CertificateSummary,
  DocumentRecord,
  Form4aDraft,
  Form4aLineSource,
  Form4aValidation,
  GctInputCreditEligibility,
  GctRefundChoice,
  GctSpecialFormType,
  GctTransactionCategory,
  GeneratedTaxFormStatus,
  GeneratedTaxFormSummary,
  SessionUser,
  TaxBreakdownResponse,
  TaxCreditLedgerEntry,
  TaxFormIssue,
  TaxFormPreview,
  TaxFormReconciliationCheck,
  TaxRule,
} from '../types'

type TaxFlowProps = {
  user: SessionUser
  activeBusiness: Business | null
  workspaceRevision?: number
}

type TaxEngineTab = 'DASHBOARD' | 'FORM_4A' | 'PROFILE' | 'RULES' | 'CERTIFICATES'

type DraftEditorState = {
  newAddressFlag: boolean
  revisedReturnFlag: boolean
  balanceBroughtForward: string
  adjustmentAmount: string
  adjustmentDescription: string
  refundChoice: GctRefundChoice
  gctBeingPaid: string
  gojSubsidyAmount: string
  responsibleOfficerName: string
  responsibleOfficerTitle: string
  preparerName: string
  preparerAddress: string
  preparerTrn: string
  preparerContactNumber: string
}

type ProfileEditorState = {
  registeredBusinessName: string
  trn: string
  registeredAddress: string
  businessActivity: string
  responsibleOfficerName: string
  responsibleOfficerTitle: string
  preparerName: string
  preparerAddress: string
  preparerTrn: string
  preparerContactNumber: string
  specialFormType: GctSpecialFormType
}

type LineInspectorState = {
  open: boolean
  loading: boolean
  lineSource: Form4aLineSource | null
  records: DocumentRecord[]
  error: string
}

const ADMIN_ROLES = new Set<SessionUser['role']>(['SUPER_ADMIN', 'ADMIN'])
const MUTATING_ROLES = new Set<SessionUser['role']>(['SUPER_ADMIN', 'ADMIN', 'CLIENT'])

const TRANSACTION_CATEGORY_OPTIONS: GctTransactionCategory[] = [
  'STANDARD_RATED_SUPPLY',
  'OTHER_RATE_SUPPLY',
  'EXEMPT_SUPPLY',
  'ZERO_RATED_SUPPLY',
  'EXPORT_SUPPLY',
  'IMPORTED_SERVICE_SUPPLY',
  'LOCAL_PURCHASE',
  'LOCAL_EXPENSE',
  'IMPORTED_GOODS',
  'IMPORTED_SERVICE_PURCHASE',
  'CAPITAL_GOODS',
  'GCT_WITHHELD_BY_TWE',
  'OUTPUT_TAX_ADJUSTMENT',
  'INPUT_TAX_ADJUSTMENT',
  'PERSONAL_NON_BUSINESS_USE',
  'MIXED_USE',
  'DEFERRED_GCT',
  'OTHER',
]

const CREDIT_ELIGIBILITY_OPTIONS: GctInputCreditEligibility[] = [
  'ELIGIBLE',
  'INELIGIBLE',
  'PARTIAL',
  'NEEDS_REVIEW',
]

const SPECIAL_FORM_OPTIONS: GctSpecialFormType[] = [
  'STANDARD',
  'TOURISM',
  'INSURANCE',
  'POWER_SUPPLY',
]

export default function TaxFlow({ user, activeBusiness, workspaceRevision = 0 }: TaxFlowProps) {
  const currentYear = new Date().getFullYear()
  const [activeTab, setActiveTab] = useState<TaxEngineTab>('FORM_4A')
  const [periodView, setPeriodView] = useState<'monthly' | 'quarterly' | 'overall'>('monthly')
  const [periodValue, setPeriodValue] = useState<number | undefined>(undefined)
  const [periodYear, setPeriodYear] = useState(currentYear)
  const [taxType, setTaxType] = useState<'income' | 'expenditure'>('income')
  const [breakdown, setBreakdown] = useState<TaxBreakdownResponse | null>(null)
  const [formPreview, setFormPreview] = useState<TaxFormPreview | null>(null)
  const [draft, setDraft] = useState<Form4aDraft | null>(null)
  const [validation, setValidation] = useState<Form4aValidation | null>(null)
  const [profile, setProfile] = useState<BusinessGctProfile | null>(null)
  const [ledger, setLedger] = useState<TaxCreditLedgerEntry[]>([])
  const [generatedForms, setGeneratedForms] = useState<GeneratedTaxFormSummary[]>([])
  const [rules, setRules] = useState<TaxRule[]>([])
  const [certificates, setCertificates] = useState<CertificateSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [creditToApply, setCreditToApply] = useState('0')
  const [refreshing, setRefreshing] = useState(false)
  const [downloadingReport, setDownloadingReport] = useState(false)
  const [downloadingForm, setDownloadingForm] = useState(false)
  const [openingFormId, setOpeningFormId] = useState<number | null>(null)
  const [updatingFormId, setUpdatingFormId] = useState<number | null>(null)
  const [editingRule, setEditingRule] = useState<TaxRule | null>(null)
  const [savingRule, setSavingRule] = useState(false)
  const [certificateFile, setCertificateFile] = useState<File | null>(null)
  const [uploadingCertificate, setUploadingCertificate] = useState(false)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [previewTitle, setPreviewTitle] = useState('')
  const [previewLoading, setPreviewLoading] = useState(false)
  const [savingProfile, setSavingProfile] = useState(false)
  const [savingDraft, setSavingDraft] = useState(false)
  const [previewStale, setPreviewStale] = useState(false)
  const workspaceRequestRef = useRef(0)
  const [lineInspector, setLineInspector] = useState<LineInspectorState>({
    open: false,
    loading: false,
    lineSource: null,
    records: [],
    error: '',
  })
  const [profileForm, setProfileForm] = useState<ProfileEditorState>(() => emptyProfileForm())
  const [draftForm, setDraftForm] = useState<DraftEditorState>(() => emptyDraftForm())

  const filter = useMemo(
    () => getCurrentReportingFilter(periodView, periodValue, periodYear),
    [periodValue, periodView, periodYear],
  )

  const yearOptions = Array.from({ length: 6 }, (_, index) => currentYear - index)
  const canManageRules = ADMIN_ROLES.has(user.role)
  const canMutateReturns = MUTATING_ROLES.has(user.role)
  const canGenerateForms = ADMIN_ROLES.has(user.role)
  const businessIdForBreakdown = activeBusiness?.id ?? user.businessId ?? 0
  const selectedBusinessId = activeBusiness?.id ?? user.businessId ?? undefined
  const selectedSummary = breakdown?.taxSummary?.[taxType]?.[
    periodView === 'monthly' ? 'monthly' : periodView === 'quarterly' ? 'quarterly' : 'overall'
  ]
  const selectedBreakdown = breakdown?.taxBreakdown?.[taxType]?.[
    periodView === 'monthly' ? 'monthly' : periodView === 'quarterly' ? 'quarterly' : 'overall'
  ] || []
  const groupedLines = useMemo(() => groupLinesBySection(draft?.lines || []), [draft?.lines])

  useEffect(() => {
    setFormPreview(null)
    setDraft(null)
    setValidation(null)
    setProfile(null)
    setLedger([])
    setGeneratedForms([])
    setCertificates([])
    setBreakdown(null)
    setPreviewStale(true)
    void loadWorkspace()
  }, [businessIdForBreakdown, filter.periodType, filter.year, filter.periodValue, user.role, workspaceRevision])

  useEffect(() => {
    if (profile) {
      setProfileForm({
        registeredBusinessName: profile.registeredBusinessName || '',
        trn: profile.trn || '',
        registeredAddress: profile.registeredAddress || '',
        businessActivity: profile.businessActivity || '',
        responsibleOfficerName: profile.responsibleOfficerName || '',
        responsibleOfficerTitle: profile.responsibleOfficerTitle || '',
        preparerName: profile.preparerName || '',
        preparerAddress: profile.preparerAddress || '',
        preparerTrn: profile.preparerTrn || '',
        preparerContactNumber: profile.preparerContactNumber || '',
        specialFormType: profile.specialFormType,
      })
    }
  }, [profile])

  useEffect(() => {
    if (draft) {
      setDraftForm({
        newAddressFlag: draft.newAddressFlag,
        revisedReturnFlag: draft.revisedReturnFlag,
        balanceBroughtForward: draft.balanceBroughtForward != null ? String(draft.balanceBroughtForward) : '',
        adjustmentAmount: draft.adjustmentAmount != null ? String(draft.adjustmentAmount) : '',
        adjustmentDescription: draft.adjustmentDescription || '',
        refundChoice: draft.refundChoice,
        gctBeingPaid: draft.gctBeingPaid != null ? String(draft.gctBeingPaid) : '',
        gojSubsidyAmount: draft.gojSubsidyAmount != null ? String(draft.gojSubsidyAmount) : '',
        responsibleOfficerName: draft.responsibleOfficerName || '',
        responsibleOfficerTitle: draft.responsibleOfficerTitle || '',
        preparerName: draft.preparerName || '',
        preparerAddress: draft.preparerAddress || '',
        preparerTrn: draft.preparerTrn || '',
        preparerContactNumber: draft.preparerContactNumber || '',
      })
    }
  }, [draft])

  async function loadWorkspace() {
    const requestId = workspaceRequestRef.current + 1
    workspaceRequestRef.current = requestId
    setLoading(true)
    setError('')

    try {
      const [
        nextPreview,
        nextDraft,
        nextValidation,
        nextProfile,
        nextLedger,
        nextGeneratedForms,
        nextCertificates,
        nextRules,
        nextBreakdown,
      ] = await Promise.all([
        api.getTaxFormPreview(filter, parseInputNumber(creditToApply), selectedBusinessId).catch(() => null),
        api.getForm4aDraft(filter, selectedBusinessId).catch(() => null),
        api.validateForm4aDraft(filter, selectedBusinessId).catch(() => null),
        api.getBusinessGctProfile(selectedBusinessId).catch(() => null),
        api.getTaxCreditLedger(selectedBusinessId).catch(() => []),
        api.getGeneratedForms(selectedBusinessId).catch(() => []),
        api.getCertificates(selectedBusinessId).catch(() => []),
        canManageRules ? api.getTaxRules().catch(() => []) : Promise.resolve([]),
        businessIdForBreakdown ? api.getTaxBreakdown(businessIdForBreakdown, filter).catch(() => null) : Promise.resolve(null),
      ])

      if (requestId !== workspaceRequestRef.current) {
        return
      }
      setFormPreview(nextPreview)
      setDraft(nextDraft)
      setValidation(nextValidation)
      setProfile(nextProfile)
      setLedger(nextLedger)
      setGeneratedForms(nextGeneratedForms)
      setCertificates(nextCertificates)
      setRules(nextRules)
      setBreakdown(nextBreakdown)
      setPreviewStale(false)
      if (nextPreview) {
        setCreditToApply(String(nextPreview.requestedCreditAmount || 0))
      }
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to load Tax Engine workspace.')
    } finally {
      setLoading(false)
    }
  }

  async function handleRefreshAll() {
    setRefreshing(true)
    await loadWorkspace()
    setRefreshing(false)
  }

  async function handleSaveProfile() {
    setSavingProfile(true)
    setError('')
    try {
      const saved = await api.updateBusinessGctProfile(profileForm, selectedBusinessId)
      setProfile(saved)
      setPreviewStale(true)
      await handleRefreshAll()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to save GCT profile.')
    } finally {
      setSavingProfile(false)
    }
  }

  async function handleSaveDraft() {
    setSavingDraft(true)
    setError('')
    try {
      const saved = await api.updateForm4aDraft(filter, {
        newAddressFlag: draftForm.newAddressFlag,
        revisedReturnFlag: draftForm.revisedReturnFlag,
        balanceBroughtForward: parseNullableInputNumber(draftForm.balanceBroughtForward),
        adjustmentAmount: parseNullableInputNumber(draftForm.adjustmentAmount),
        adjustmentDescription: draftForm.adjustmentDescription,
        refundChoice: draftForm.refundChoice,
        gctBeingPaid: parseNullableInputNumber(draftForm.gctBeingPaid),
        gojSubsidyAmount: parseNullableInputNumber(draftForm.gojSubsidyAmount),
        responsibleOfficerName: draftForm.responsibleOfficerName,
        responsibleOfficerTitle: draftForm.responsibleOfficerTitle,
        preparerName: draftForm.preparerName,
        preparerAddress: draftForm.preparerAddress,
        preparerTrn: draftForm.preparerTrn,
        preparerContactNumber: draftForm.preparerContactNumber,
      }, selectedBusinessId)
      setDraft(saved)
      setValidation(await api.validateForm4aDraft(filter, selectedBusinessId))
      setFormPreview(await api.getTaxFormPreview(filter, parseInputNumber(creditToApply), selectedBusinessId))
      setPreviewStale(false)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to save Form 4A draft.')
    } finally {
      setSavingDraft(false)
    }
  }

  async function handleOpenLineInspector(lineCode: string) {
    setLineInspector({
      open: true,
      loading: true,
      lineSource: null,
      records: [],
      error: '',
    })

    try {
      const [lineSource, records] = await Promise.all([
        api.getForm4aLineSources(filter, lineCode, selectedBusinessId),
        api.getForm4aLineRecords(filter, lineCode, selectedBusinessId),
      ])
      setLineInspector({
        open: true,
        loading: false,
        lineSource,
        records,
        error: '',
      })
    } catch (requestError) {
      setLineInspector({
        open: true,
        loading: false,
        lineSource: null,
        records: [],
        error: requestError instanceof Error ? requestError.message : 'Unable to load line source records.',
      })
    }
  }

  async function handleDownloadReport() {
    setDownloadingReport(true)
    try {
      const response = await api.downloadDetailedReport(filter)
      saveBlobDownload(response.blob, response.fileName)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to download detailed report.')
    } finally {
      setDownloadingReport(false)
    }
  }

  async function handleGenerateForm() {
    if (!formPreview) {
      return
    }

    setDownloadingForm(true)
    setError('')
    try {
      const response = await api.downloadTaxForm(
        filter,
        parseInputNumber(creditToApply),
        formPreview.sourceSnapshotHash,
        selectedBusinessId,
      )
      saveBlobDownload(response.blob, response.fileName)
      await handleRefreshAll()
    } catch (requestError) {
      const message = requestError instanceof Error ? requestError.message : 'Unable to generate Form 4A.'
      if (message.toLowerCase().includes('preview snapshot is stale') || message.toLowerCase().includes('source information changed')) {
        setPreviewStale(true)
        setError('Source information changed. The Form 4A preview was refreshed; review the updated values before generating again.')
        await handleRefreshAll()
      } else {
        setError(message)
      }
    } finally {
      setDownloadingForm(false)
    }
  }

  async function handleOpenGeneratedForm(formId: number, mode: 'preview' | 'download') {
    setOpeningFormId(formId)
    setError('')
    try {
      const access = await api.getGeneratedFormAccess(formId, selectedBusinessId)
      window.open(mode === 'preview' ? access.previewUrl : access.downloadUrl, '_blank', 'noopener,noreferrer')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to open stored form.')
    } finally {
      setOpeningFormId(null)
    }
  }

  async function handleStatusUpdate(formId: number, status: GeneratedTaxFormStatus) {
    setUpdatingFormId(formId)
    setError('')
    try {
      await api.updateGeneratedFormStatus(formId, status, selectedBusinessId)
      setGeneratedForms(await api.getGeneratedForms(selectedBusinessId))
      setFormPreview(await api.getTaxFormPreview(filter, parseInputNumber(creditToApply), selectedBusinessId))
      setPreviewStale(false)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to update generated form status.')
    } finally {
      setUpdatingFormId(null)
    }
  }

  async function handleSaveRule() {
    if (!editingRule) {
      return
    }
    setSavingRule(true)
    try {
      const updated = await api.updateTaxRule(editingRule.id, editingRule)
      setRules((current) => current.map((rule) => (rule.id === updated.id ? updated : rule)))
      setEditingRule(null)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to save tax rule.')
    } finally {
      setSavingRule(false)
    }
  }

  async function handleUploadCertificate(event: React.FormEvent) {
    event.preventDefault()
    if (!certificateFile) {
      setError('Choose a PDF certificate before uploading.')
      return
    }
    setUploadingCertificate(true)
    try {
      await api.uploadCertificate(certificateFile, selectedBusinessId)
      setCertificateFile(null)
      setCertificates(await api.getCertificates(selectedBusinessId))
      setPreviewStale(true)
      await handleRefreshAll()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to upload certificate.')
    } finally {
      setUploadingCertificate(false)
    }
  }

  async function handlePreviewCertificate(certificate: CertificateSummary) {
    setPreviewLoading(true)
    setPreviewTitle(certificate.fileName)
    try {
      const access = await api.getCertificateAccess(certificate.id)
      setPreviewUrl(access.previewUrl)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to open certificate preview.')
    } finally {
      setPreviewLoading(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
        <div>
          <h2 className="text-xl font-bold text-slate-800">Tax Engine Workspace</h2>
          <p className="text-xs font-medium text-slate-500">
            Form 4A review, GCT profile control, credit workflows, and auditable tax classification for the selected period.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleRefreshAll()}
            disabled={refreshing}
            className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin text-blue-600' : 'text-slate-500'}`} />
            <span>{refreshing ? 'Refreshing...' : 'Refresh workspace'}</span>
          </button>
          <button
            type="button"
            onClick={() => void handleDownloadReport()}
            disabled={downloadingReport}
            className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            {downloadingReport ? <RefreshCw className="h-4 w-4 animate-spin text-blue-600" /> : <FileSpreadsheet className="h-4 w-4 text-blue-600" />}
            <span>{downloadingReport ? 'Preparing report...' : 'Download detailed report'}</span>
          </button>
        </div>
      </div>

      {error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-700">{error}</div>
      ) : null}

      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
        <select
          value={periodView}
          onChange={(event) => {
            setPeriodView(event.target.value as typeof periodView)
            setPeriodValue(undefined)
          }}
          className="rounded border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-700"
        >
          <option value="monthly">Monthly</option>
          <option value="quarterly">Quarterly</option>
          <option value="overall">Overall</option>
        </select>
        <select
          value={periodYear}
          onChange={(event) => setPeriodYear(Number(event.target.value))}
          className="rounded border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-700"
        >
          {yearOptions.map((year) => <option key={year} value={year}>{year}</option>)}
        </select>
        {periodView !== 'overall' ? (
          <select
            value={periodValue ?? ''}
            onChange={(event) => setPeriodValue(event.target.value ? Number(event.target.value) : undefined)}
            className="rounded border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-700"
          >
            <option value="">Current {periodView === 'monthly' ? 'month' : 'quarter'}</option>
            {periodView === 'monthly'
              ? REPORTING_MONTH_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)
              : [1, 2, 3, 4].map((value) => <option key={value} value={value}>Q{value}</option>)}
          </select>
        ) : null}
        {activeTab === 'DASHBOARD' ? (
          <select
            value={taxType}
            onChange={(event) => setTaxType(event.target.value as typeof taxType)}
            className="rounded border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-700"
          >
            <option value="income">Output-side view</option>
            <option value="expenditure">Input-side view</option>
          </select>
        ) : null}
        <span className="rounded bg-white px-2 py-1 text-[11px] font-semibold text-slate-500">
          {draft?.periodStartDate ? `${formatDate(draft.periodStartDate)} to ${formatDate(draft.periodEndDate)}` : 'Period loading'}
        </span>
        <span className="rounded bg-white px-2 py-1 text-[11px] font-semibold text-slate-500">
          {activeBusiness?.name || user.businessName || 'Workspace business'}
        </span>
      </div>

      <div className="flex border-b border-slate-200">
        {[
          { id: 'FORM_4A', label: 'Form 4A Review', icon: FileText },
          { id: 'PROFILE', label: 'GCT Profile', icon: Building2 },
          { id: 'DASHBOARD', label: 'GCT Analytics', icon: Percent },
          { id: 'RULES', label: 'Tax Rules', icon: Layers3 },
          { id: 'CERTIFICATES', label: 'Certificates', icon: Award },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id as TaxEngineTab)}
            className={`flex items-center gap-1.5 border-b-2 px-5 py-3.5 text-xs font-semibold tracking-wide transition ${
              activeTab === tab.id
                ? 'border-blue-500 text-blue-700'
                : 'border-transparent text-slate-400 hover:border-slate-300 hover:text-slate-800'
            }`}
          >
            <tab.icon className="h-4 w-4" />
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex flex-col items-center justify-center gap-2 py-24">
          <RefreshCw className="h-6 w-6 animate-spin text-blue-500" />
          <span className="font-mono text-xs text-slate-400">Loading Tax Engine workspace...</span>
        </div>
      ) : null}

      {!loading && activeTab === 'FORM_4A' ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(22rem,1fr)]">
            <div className="space-y-6">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h3 className="text-sm font-bold uppercase tracking-wider text-slate-800">Return Readiness</h3>
                    <p className="text-[11px] text-slate-500">
                      Review the structured draft before generating the official PDF.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge label={draft?.status || 'DRAFT'} tone={draft?.status === 'READY' ? 'success' : draft?.status === 'NEEDS_REVIEW' ? 'warning' : 'neutral'} />
                    {draft?.stale ? <StatusBadge label="STALE DRAFT" tone="error" /> : null}
                    {validation?.ready ? <StatusBadge label="VALIDATED" tone="success" /> : null}
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-4">
                  <MetricCard label="Output GCT" value={formatCurrency(formPreview?.outputTax)} />
                  <MetricCard label="Input GCT" value={formatCurrency(formPreview?.inputTax)} />
                  <MetricCard label="Net Position" value={formatCurrency(formPreview?.netTaxPosition)} strong />
                  <MetricCard label="Final Payable" value={formatCurrency(formPreview?.finalTaxPayable)} strong />
                </div>

                <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
                  <IssuePanel
                    title="Blocking Issues"
                    emptyMessage="No blocking issues are currently preventing draft validation."
                    issues={draft?.blockingIssues || validation?.blockingIssues || []}
                    tone="error"
                  />
                  <IssuePanel
                    title="Warnings"
                    emptyMessage="No draft warnings are currently active."
                    issues={draft?.warnings || validation?.warnings || []}
                    tone="warning"
                  />
                </div>
              </div>

              <div className="space-y-5">
                {Object.entries(groupedLines).map(([section, lines]) => (
                  <div key={section} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                    <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
                      <div>
                        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800">{section}</h4>
                        <p className="text-[10px] text-slate-400">Click a populated line to inspect contributing records.</p>
                      </div>
                      <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-bold text-slate-600">
                        {lines.length} line{lines.length === 1 ? '' : 's'}
                      </span>
                    </div>

                    <div className="space-y-2.5">
                      {lines.map((line) => {
                        const clickable = line.contributingDocumentIds.length > 0
                        return (
                          <button
                            key={line.lineCode}
                            type="button"
                            onClick={() => {
                              if (clickable) {
                                void handleOpenLineInspector(line.lineCode)
                              }
                            }}
                            className={`w-full rounded-xl border p-4 text-left transition ${
                              clickable ? 'border-slate-200 bg-white hover:border-blue-300 hover:shadow-sm' : 'border-slate-100 bg-slate-50'
                            }`}
                          >
                            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="rounded bg-slate-900 px-2 py-0.5 font-mono text-[10px] font-bold text-white">
                                    {line.lineCode}
                                  </span>
                                  <span className="text-xs font-semibold text-slate-800">{line.label}</span>
                                  <ProvenanceBadge provenance={line.provenance} />
                                  {line.requiresReview ? <StatusBadge label="Needs Review" tone="warning" /> : null}
                                  {line.editable ? <StatusBadge label="Manual Field" tone="neutral" /> : null}
                                </div>
                                <p className="mt-1 text-[11px] text-slate-500">
                                  {clickable
                                    ? `${line.contributingDocumentIds.length} contributing record${line.contributingDocumentIds.length === 1 ? '' : 's'}`
                                    : 'No direct transaction drill-down for this line'}
                                </p>
                              </div>
                              <div className="flex items-center gap-3">
                                <span className="font-mono text-lg font-bold text-slate-900">{line.renderedValue || 'Blank'}</span>
                                {clickable ? <FileSearch className="h-4 w-4 text-blue-600" /> : null}
                              </div>
                            </div>
                          </button>
                        )
                      })}
                    </div>
                  </div>
                ))}
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="mb-4 border-b border-slate-100 pb-3">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800">Generated History</h4>
                  <p className="text-[10px] text-slate-400">Historical Form 4A PDFs are immutable snapshots. Use the live preview above to review current data before generating a new version.</p>
                </div>
                <div className="space-y-3">
                  {generatedForms.map((form) => (
                    <div key={form.id} className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs">
                      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-slate-800">{form.periodLabel}</span>
                            <StatusBadge label={titleCase(form.status)} tone={statusTone(form.status)} />
                          </div>
                          <p className="mt-1 text-[11px] text-slate-500">
                            Historical {form.periodLabel} | Version {form.versionNumber} | Created {formatDateTime(form.createdAt)} | Final payable {formatCurrency(form.finalTaxPayable)}
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => void handleOpenGeneratedForm(form.id, 'preview')}
                            disabled={openingFormId === form.id}
                            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                          >
                            Preview
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleOpenGeneratedForm(form.id, 'download')}
                            disabled={openingFormId === form.id}
                            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                          >
                            Download
                          </button>
                          {renderStatusActions(form, updatingFormId, handleStatusUpdate)}
                        </div>
                      </div>
                    </div>
                  ))}
                  {generatedForms.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
                      No Form 4A PDFs have been generated for this workspace yet.
                    </div>
                  ) : null}
                </div>
              </div>
            </div>

            <div className="space-y-6">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="mb-3 border-b border-slate-100 pb-3">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800">Return Controls</h4>
                  <p className="text-[10px] text-slate-400">Manual data stays separate from computed lines and is saved into the period draft.</p>
                </div>

                <div className="grid grid-cols-1 gap-3">
                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                    <input
                      type="checkbox"
                      checked={draftForm.newAddressFlag}
                      onChange={(event) => setDraftForm((current) => ({ ...current, newAddressFlag: event.target.checked }))}
                      disabled={!canMutateReturns}
                    />
                    New address
                  </label>
                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                    <input
                      type="checkbox"
                      checked={draftForm.revisedReturnFlag}
                      onChange={(event) => setDraftForm((current) => ({ ...current, revisedReturnFlag: event.target.checked }))}
                      disabled={!canMutateReturns}
                    />
                    Revised return
                  </label>
                  <FieldInput label="Balance brought forward" value={draftForm.balanceBroughtForward} onChange={(value) => setDraftForm((current) => ({ ...current, balanceBroughtForward: value }))} disabled={!canMutateReturns} />
                  <FieldInput label="Adjustment amount" value={draftForm.adjustmentAmount} onChange={(value) => setDraftForm((current) => ({ ...current, adjustmentAmount: value }))} disabled={!canMutateReturns} />
                  <TextAreaField label="Adjustment description" value={draftForm.adjustmentDescription} onChange={(value) => setDraftForm((current) => ({ ...current, adjustmentDescription: value }))} disabled={!canMutateReturns} rows={3} />
                  <SelectField
                    label="Refund or credit"
                    value={draftForm.refundChoice}
                    onChange={(value) => setDraftForm((current) => ({ ...current, refundChoice: value as GctRefundChoice }))}
                    disabled={!canMutateReturns}
                    options={[
                      { value: 'NONE', label: 'None' },
                      { value: 'REFUND', label: 'Refund' },
                      { value: 'CREDIT', label: 'Credit' },
                    ]}
                  />
                  <FieldInput label="GOJ subsidy amount" value={draftForm.gojSubsidyAmount} onChange={(value) => setDraftForm((current) => ({ ...current, gojSubsidyAmount: value }))} disabled={!canMutateReturns} />
                  <FieldInput label="GCT being paid" value={draftForm.gctBeingPaid} onChange={(value) => setDraftForm((current) => ({ ...current, gctBeingPaid: value }))} disabled={!canMutateReturns} />
                </div>

                <div className="mt-4 rounded-xl border border-slate-100 bg-slate-50 p-3 text-[11px] text-slate-600">
                  <div className="flex items-center justify-between">
                    <span>Available credit</span>
                    <span className="font-mono text-slate-800">{formatCurrency(formPreview?.availableCreditBalance)}</span>
                  </div>
                  <div className="mt-2 flex items-center justify-between">
                    <span>Requested credit</span>
                    <input
                      value={creditToApply}
                      onChange={(event) => setCreditToApply(event.target.value)}
                      className="w-28 rounded border border-slate-200 bg-white px-2 py-1 text-right font-mono text-[11px] text-slate-800"
                    />
                  </div>
                  <div className="mt-2 flex items-center justify-between">
                    <span>Final payable</span>
                    <span className="font-mono font-bold text-blue-700">{formatCurrency(formPreview?.finalTaxPayable)}</span>
                  </div>
                </div>

                {!canMutateReturns ? (
                  <div className="mt-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                    <ShieldAlert className="mt-0.5 h-4 w-4 flex-shrink-0" />
                    <span>Auditor access stays read-only. Draft edits and generation require client or admin roles.</span>
                  </div>
                ) : null}

                <div className="mt-5 flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => void handleSaveDraft()}
                    disabled={!canMutateReturns || savingDraft}
                    className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white py-2.5 text-xs font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-60"
                  >
                    {savingDraft ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                    <span>{savingDraft ? 'Saving draft...' : 'Save return controls'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleRefreshAll()}
                    disabled={refreshing}
                    className="rounded-xl border border-slate-200 bg-white py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                  >
                    Refresh preview and validation
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleGenerateForm()}
                    disabled={downloadingForm || loading || previewStale || !formPreview?.readyForGeneration || !canGenerateForms}
                    className="flex items-center justify-center gap-2 rounded-xl bg-slate-900 py-2.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-60"
                  >
                    {downloadingForm ? <RefreshCw className="h-4.5 w-4.5 animate-spin" /> : <Download className="h-4.5 w-4.5" />}
                    <span>{downloadingForm ? 'Generating Form...' : 'Generate official Form 4A'}</span>
                  </button>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="mb-3 border-b border-slate-100 pb-3">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800">Preparer & Declaration</h4>
                </div>
                <div className="space-y-3">
                  <FieldInput label="Responsible officer" value={draftForm.responsibleOfficerName} onChange={(value) => setDraftForm((current) => ({ ...current, responsibleOfficerName: value }))} disabled={!canMutateReturns} />
                  <FieldInput label="Responsible officer title" value={draftForm.responsibleOfficerTitle} onChange={(value) => setDraftForm((current) => ({ ...current, responsibleOfficerTitle: value }))} disabled={!canMutateReturns} />
                  <FieldInput label="Preparer name" value={draftForm.preparerName} onChange={(value) => setDraftForm((current) => ({ ...current, preparerName: value }))} disabled={!canMutateReturns} />
                  <TextAreaField label="Preparer address" value={draftForm.preparerAddress} onChange={(value) => setDraftForm((current) => ({ ...current, preparerAddress: value }))} disabled={!canMutateReturns} rows={3} />
                  <FieldInput label="Preparer TRN" value={draftForm.preparerTrn} onChange={(value) => setDraftForm((current) => ({ ...current, preparerTrn: value }))} disabled={!canMutateReturns} />
                  <FieldInput label="Preparer contact" value={draftForm.preparerContactNumber} onChange={(value) => setDraftForm((current) => ({ ...current, preparerContactNumber: value }))} disabled={!canMutateReturns} />
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="mb-3 border-b border-slate-100 pb-3">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800">Preview Contract</h4>
                </div>
                <div className="space-y-2 text-[11px] text-slate-600">
                  <div className="flex items-center justify-between">
                    <span>Template</span>
                    <span className="font-mono text-slate-800">{formPreview?.templateVersion || draft?.templateRevision || 'Not available'}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>Calculation</span>
                    <span className="font-mono text-slate-800">{draft?.sourceCalculationVersion || formPreview?.calculationVersion || 'Not available'}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>Snapshot hash</span>
                    <span className="max-w-36 truncate font-mono text-slate-800">{draft?.sourceSnapshotHash || formPreview?.sourceSnapshotHash || 'Not available'}</span>
                  </div>
                </div>

                {formPreview?.manualCompletionItems?.length ? (
                  <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                    <p className="font-bold">Manual completion notes</p>
                    <div className="mt-2 space-y-1">
                      {formPreview.manualCompletionItems.map((item) => (
                        <p key={item}>{item}</p>
                      ))}
                    </div>
                  </div>
                ) : null}

                {formPreview?.reconciliationChecks?.length ? (
                  <div className="mt-4 space-y-2">
                    {formPreview.reconciliationChecks.map((check) => (
                      <ReconciliationRow key={check.code} check={check} />
                    ))}
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {!loading && activeTab === 'PROFILE' ? (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(22rem,1fr)]">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="mb-4 border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold uppercase tracking-wider text-slate-800">Business GCT Profile</h3>
              <p className="text-[11px] text-slate-500">
                These filing-identity values are the canonical source for Form 4A Section A. Business values are used only when the corresponding GCT profile field is blank.
              </p>
            </div>

            {profile?.identityConflicts?.length ? (
              <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-[11px] text-amber-800">
                <p className="font-bold">GCT profile values differ from the general Business record</p>
                <p className="mt-1">Form 4A currently uses the GCT profile values. Review the differences before synchronizing.</p>
                <button
                  type="button"
                  disabled={!canMutateReturns || savingProfile || !activeBusiness}
                  onClick={() => {
                    if (!activeBusiness || !profile) return
                    void (async () => {
                      setSavingProfile(true)
                      try {
                        const synced = await api.updateBusinessGctProfile({
                          ...profileForm,
                          registeredBusinessName: activeBusiness.name,
                          trn: activeBusiness.registrationNumber,
                          registeredAddress: activeBusiness.address,
                        }, selectedBusinessId)
                        setProfile(synced)
                        setPreviewStale(true)
                        await handleRefreshAll()
                      } finally {
                        setSavingProfile(false)
                      }
                    })()
                  }}
                  className="mt-2 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-[11px] font-bold text-amber-900 disabled:opacity-50"
                >
                  Sync filing identity from Business
                </button>
              </div>
            ) : null}

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <FieldInput label="Registered business name" value={profileForm.registeredBusinessName} onChange={(value) => setProfileForm((current) => ({ ...current, registeredBusinessName: value }))} disabled={!canMutateReturns} />
              <FieldInput label="TRN" value={profileForm.trn} onChange={(value) => setProfileForm((current) => ({ ...current, trn: value }))} disabled={!canMutateReturns} />
              <TextAreaField label="Registered address" value={profileForm.registeredAddress} onChange={(value) => setProfileForm((current) => ({ ...current, registeredAddress: value }))} disabled={!canMutateReturns} rows={4} />
              <TextAreaField label="Business activity" value={profileForm.businessActivity} onChange={(value) => setProfileForm((current) => ({ ...current, businessActivity: value }))} disabled={!canMutateReturns} rows={4} />
              <FieldInput label="Responsible officer" value={profileForm.responsibleOfficerName} onChange={(value) => setProfileForm((current) => ({ ...current, responsibleOfficerName: value }))} disabled={!canMutateReturns} />
              <FieldInput label="Responsible officer title" value={profileForm.responsibleOfficerTitle} onChange={(value) => setProfileForm((current) => ({ ...current, responsibleOfficerTitle: value }))} disabled={!canMutateReturns} />
              <FieldInput label="Preparer name" value={profileForm.preparerName} onChange={(value) => setProfileForm((current) => ({ ...current, preparerName: value }))} disabled={!canMutateReturns} />
              <FieldInput label="Preparer TRN" value={profileForm.preparerTrn} onChange={(value) => setProfileForm((current) => ({ ...current, preparerTrn: value }))} disabled={!canMutateReturns} />
              <TextAreaField label="Preparer address" value={profileForm.preparerAddress} onChange={(value) => setProfileForm((current) => ({ ...current, preparerAddress: value }))} disabled={!canMutateReturns} rows={4} />
              <FieldInput label="Preparer contact number" value={profileForm.preparerContactNumber} onChange={(value) => setProfileForm((current) => ({ ...current, preparerContactNumber: value }))} disabled={!canMutateReturns} />
              <div className="md:col-span-2">
                <SelectField
                  label="Specialized reporting"
                  value={profileForm.specialFormType}
                  onChange={(value) => setProfileForm((current) => ({ ...current, specialFormType: value as GctSpecialFormType }))}
                  disabled={!canMutateReturns}
                  options={SPECIAL_FORM_OPTIONS.map((option) => ({ value: option, label: titleCase(option) }))}
                />
              </div>
            </div>

            <div className="mt-5 flex items-center gap-3">
              <button
                type="button"
                onClick={() => void handleSaveProfile()}
                disabled={!canMutateReturns || savingProfile}
                className="flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-60"
              >
                {savingProfile ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                <span>{savingProfile ? 'Saving profile...' : 'Save GCT profile'}</span>
              </button>
              {profile?.fallbackToBusinessRecord ? (
                <span className="text-[11px] font-semibold text-amber-700">
                  Using fallback values from the business record until this profile is saved.
                </span>
              ) : null}
            </div>
          </div>

          <div className="space-y-6">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="mb-3 border-b border-slate-100 pb-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800">Profile Impact</h4>
              </div>
              <div className="space-y-3 text-[11px] text-slate-600">
                <p>Section A boxes 1, 2, and 4 are populated from this profile instead of recent invoices.</p>
                <p>Preparer and declaration details stay explicit and reviewable at the return level.</p>
                <p>Specialized reporting flags help determine whether tourism, insurance, or power-supply sections should activate.</p>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="mb-3 border-b border-slate-100 pb-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800">Current Preview Values</h4>
              </div>
              <div className="space-y-2 text-[11px] text-slate-600">
                <div className="flex items-center justify-between">
                  <span>Business name</span>
                  <span className="font-semibold text-slate-800">{profile?.registeredBusinessName || 'Missing'} <small className="text-slate-400">({profile?.registeredBusinessNameSource || 'UNKNOWN'})</small></span>
                </div>
                <div className="flex items-center justify-between">
                  <span>TRN</span>
                  <span className="font-semibold text-slate-800">{profile?.trn || 'Missing'} <small className="text-slate-400">({profile?.trnSource || 'UNKNOWN'})</small></span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Registered address</span>
                  <span className="max-w-52 text-right font-semibold text-slate-800">{profile?.registeredAddress || 'Missing'} <small className="text-slate-400">({profile?.registeredAddressSource || 'UNKNOWN'})</small></span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Officer</span>
                  <span className="font-semibold text-slate-800">{profile?.responsibleOfficerName || 'Missing'}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {!loading && activeTab === 'DASHBOARD' && selectedSummary ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            <MetricBlock label="Taxable amount" value={formatCurrency(selectedSummary.totalAmount)} />
            <MetricBlock label="Output / Input GCT" value={formatCurrency(selectedSummary.totalTax)} />
            <MetricBlock label="Record coverage" value={`${selectedSummary.recordCount} records`} accent />
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800">Category Contribution</h4>
                <p className="text-[10px] text-slate-400">Live backend breakdown for the selected reporting filter</p>
              </div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                {taxType === 'income' ? 'Output-side drivers' : 'Input-side drivers'}
              </span>
            </div>
            <div className="space-y-3">
              {selectedBreakdown.map((entry) => (
                <div key={`${entry.category}-${entry.amount}`} className="rounded-lg border border-slate-100 bg-slate-50 p-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-700">{titleCase(entry.category)}</span>
                    <span className="font-mono text-slate-800">{formatCurrency(entry.amount)}</span>
                  </div>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200">
                    <div
                      className="h-full rounded-full bg-blue-500"
                      style={{ width: `${Math.min(100, selectedSummary.totalAmount > 0 ? (entry.amount / selectedSummary.totalAmount) * 100 : 0)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800">Credit Ledger</h4>
              <span className="text-[10px] text-slate-400">Latest entries</span>
            </div>
            <div className="space-y-3">
              {ledger.slice(0, 6).map((entry) => (
                <div key={entry.id} className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-800">{entry.periodLabel}</span>
                    <StatusBadge label={titleCase(entry.status || entry.entryType)} tone="neutral" />
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-2 text-[11px] text-slate-500 sm:grid-cols-4">
                    <span>Start {formatCurrency(entry.startingCreditBalance)}</span>
                    <span>Generated {formatCurrency(entry.generatedCreditAmount)}</span>
                    <span>Applied {formatCurrency(entry.appliedCreditAmount)}</span>
                    <span>End {formatCurrency(entry.endingCreditBalance)}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : null}

      {!loading && activeTab === 'RULES' ? (
        canManageRules ? (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs lg:col-span-2">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/50 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    <th className="px-4 py-3">Rule</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3 text-center">Rate</th>
                    <th className="px-4 py-3">Effective</th>
                    <th className="px-4 py-3 text-center">Edit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rules.map((rule) => (
                    <tr key={rule.id} className="hover:bg-slate-50/50">
                      <td className="px-4 py-3 font-bold text-slate-800">{rule.ruleName}</td>
                      <td className="px-4 py-3 text-slate-600">{titleCase(rule.taxCategory)}</td>
                      <td className="px-4 py-3 text-center font-mono font-bold text-indigo-700">{rule.taxPercentage}%</td>
                      <td className="px-4 py-3 text-slate-500">{formatDate(rule.effectiveDate)}</td>
                      <td className="px-4 py-3 text-center">
                        <button type="button" onClick={() => setEditingRule({ ...rule })} className="rounded border border-slate-200 px-2.5 py-1 text-[11px] font-bold text-slate-600 hover:bg-slate-50">
                          Edit
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div>
              {editingRule ? (
                <div className="space-y-4 rounded-2xl border border-blue-500/20 bg-blue-50/5 p-5 shadow-xs">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-800">GCT Rule Editor</h4>
                    <button type="button" onClick={() => setEditingRule(null)} className="text-slate-400 hover:text-slate-600">
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <input value={editingRule.ruleName} onChange={(event) => setEditingRule((current) => current ? { ...current, ruleName: event.target.value } : current)} className="w-full rounded border border-slate-200 p-2 text-xs" />
                  <select value={editingRule.taxCategory} onChange={(event) => setEditingRule((current) => current ? { ...current, taxCategory: event.target.value } : current)} className="w-full rounded border border-slate-200 p-2 text-xs">
                    {['STANDARD_RATED', 'TOURISM_RATE', 'TELECOMMUNICATIONS_RATE', 'ZERO_RATED', 'EXEMPT'].map((option) => (
                      <option key={option} value={option}>{titleCase(option)}</option>
                    ))}
                  </select>
                  <input type="number" step="0.01" value={editingRule.taxPercentage} onChange={(event) => setEditingRule((current) => current ? { ...current, taxPercentage: Number(event.target.value) } : current)} className="w-full rounded border border-slate-200 p-2 text-xs font-mono" />
                  <input type="date" value={editingRule.effectiveDate} onChange={(event) => setEditingRule((current) => current ? { ...current, effectiveDate: event.target.value } : current)} className="w-full rounded border border-slate-200 p-2 text-xs" />
                  <input type="date" value={editingRule.expirationDate || ''} onChange={(event) => setEditingRule((current) => current ? { ...current, expirationDate: event.target.value || null } : current)} className="w-full rounded border border-slate-200 p-2 text-xs" />
                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                    <input type="checkbox" checked={editingRule.activeStatus} onChange={(event) => setEditingRule((current) => current ? { ...current, activeStatus: event.target.checked } : current)} />
                    Active rule
                  </label>
                  <button type="button" onClick={() => void handleSaveRule()} disabled={savingRule} className="flex w-full items-center justify-center gap-1 rounded bg-blue-600 py-2 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-60">
                    {savingRule ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                    <span>{savingRule ? 'Saving...' : 'Commit rule update'}</span>
                  </button>
                </div>
              ) : (
                <div className="flex h-48 flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs font-semibold text-slate-400">
                  Select a rule to edit its live backend configuration.
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-8 text-center text-xs text-rose-700">
            Tax rule editing is limited to admin roles.
          </div>
        )
      ) : null}

      {!loading && activeTab === 'CERTIFICATES' ? (
        <div className="space-y-6">
          <form onSubmit={handleUploadCertificate} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="mb-4 flex items-center gap-2">
              <Award className="h-5 w-5 text-blue-600" />
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800">Certificate Intake</h4>
                <p className="text-[10px] text-slate-400">Upload a PDF so the backend can match invoice numbers and withholding evidence.</p>
              </div>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row">
              <input type="file" accept=".pdf,application/pdf" onChange={(event) => setCertificateFile(event.target.files?.[0] || null)} className="flex-1 rounded border border-slate-200 p-2 text-xs" />
              <button type="submit" disabled={uploadingCertificate} className="rounded bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-60">
                {uploadingCertificate ? 'Uploading...' : 'Upload certificate'}
              </button>
            </div>
          </form>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {certificates.map((certificate) => (
              <div key={certificate.id} className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 transition hover:border-blue-400 hover:shadow-sm">
                <div>
                  <span className="rounded-full border border-blue-100 bg-blue-50 px-2.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-blue-800">
                    Certificate
                  </span>
                  <div className="mt-3.5">
                    <span className="block text-[9px] font-mono uppercase leading-none text-slate-400">Reference</span>
                    <h4 className="mt-1 text-sm font-black leading-none text-slate-800">{certificate.certificateReference || certificate.fileName}</h4>
                  </div>
                  <div className="mt-3 text-xs">
                    <p className="font-bold text-slate-700">{certificate.invoiceNumber || 'Invoice number not detected'}</p>
                    <p className="mt-1 text-[10px] text-slate-400">{certificate.aiSummary || 'Certificate uploaded and matched through backend analysis.'}</p>
                  </div>
                </div>
                <div className="mt-4 border-t border-slate-50 pt-3">
                  <div className="mb-3 text-[11px] text-slate-500">
                    <span className="font-semibold text-slate-700">{certificate.matchedRecords}</span> matched record(s) | {formatDateTime(certificate.uploadedAt)}
                  </div>
                  <div className="flex items-center gap-2">
                    <button type="button" onClick={() => void handlePreviewCertificate(certificate)} className="flex-1 rounded-lg border border-slate-200 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                      <Eye className="mr-1 inline h-4 w-4" />
                      Preview
                    </button>
                  </div>
                </div>
              </div>
            ))}
            {certificates.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-white p-6 text-xs text-slate-500">
                No certificates have been uploaded yet.
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      {lineInspector.open ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs">
          <div className="w-[74rem] max-w-[95vw] rounded-xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex h-14 items-center justify-between border-b border-slate-100 px-6">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-slate-800">
                  {lineInspector.lineSource?.lineCode || 'Line'} Source Records
                </span>
                <p className="text-[10px] text-slate-400">{lineInspector.lineSource?.label || 'Loading line details'}</p>
              </div>
              <button type="button" onClick={() => setLineInspector((current) => ({ ...current, open: false }))} className="text-slate-400 hover:text-slate-600">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="max-h-[70vh] overflow-y-auto p-6">
              {lineInspector.loading ? (
                <div className="flex flex-col items-center justify-center gap-2 py-20">
                  <RefreshCw className="h-6 w-6 animate-spin text-blue-500" />
                  <span className="font-mono text-xs text-slate-400">Resolving contributing records...</span>
                </div>
              ) : lineInspector.error ? (
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-700">
                  {lineInspector.error}
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
                    {lineInspector.lineSource?.recordCount || 0} contributing record{lineInspector.lineSource?.recordCount === 1 ? '' : 's'} for this Form 4A line.
                  </div>
                  {lineInspector.records.map((record) => (
                    <div key={record.id} className="rounded-xl border border-slate-200 bg-white p-4">
                      <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-bold text-slate-800">{record.fileName}</span>
                            <StatusBadge label={titleCase(record.reviewStatus || 'approved')} tone={record.reviewStatus === 'PENDING_REVIEW' ? 'warning' : 'success'} />
                          </div>
                          <p className="mt-1 text-[11px] text-slate-500">
                            {record.vendorName || 'Unknown counterparty'} | Invoice {record.invoiceNumber || 'Not captured'} | {formatDate(record.invoiceDate)}
                          </p>
                        </div>
                        <div className="grid grid-cols-2 gap-3 text-[11px] text-slate-600">
                          <span>Amount {formatCurrency(record.amount)}</span>
                          <span>Tax {formatCurrency(record.reviewedTaxAmount ?? record.aiTaxAmount)}</span>
                        </div>
                      </div>
                    </div>
                  ))}
                  {lineInspector.records.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
                      No source documents were returned for this line.
                    </div>
                  ) : null}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : null}

      {previewUrl ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs">
          <div className="w-[70rem] max-w-[95vw] rounded-xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex h-14 items-center justify-between border-b border-slate-100 px-6">
              <span className="max-w-[32rem] truncate text-xs font-bold uppercase tracking-wider text-slate-800">{previewTitle}</span>
              <button type="button" onClick={() => setPreviewUrl(null)} className="text-slate-400 hover:text-slate-600">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="border-b border-slate-800 bg-slate-900 p-3 text-[10px] font-mono text-slate-300">
              {previewLoading ? 'Resolving signed certificate URL...' : previewUrl}
            </div>
            <div className="h-[32rem] bg-slate-100 p-4">
              {previewLoading ? (
                <div className="flex h-full flex-col items-center justify-center gap-2">
                  <RefreshCw className="h-6 w-6 animate-spin text-blue-600" />
                  <span className="font-mono text-xs text-slate-500">Preparing certificate preview...</span>
                </div>
              ) : (
                <iframe title="Certificate preview" src={previewUrl} className="h-full w-full rounded-lg border border-slate-200 bg-white" />
              )}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}

function emptyProfileForm(): ProfileEditorState {
  return {
    registeredBusinessName: '',
    trn: '',
    registeredAddress: '',
    businessActivity: '',
    responsibleOfficerName: '',
    responsibleOfficerTitle: '',
    preparerName: '',
    preparerAddress: '',
    preparerTrn: '',
    preparerContactNumber: '',
    specialFormType: 'STANDARD',
  }
}

function emptyDraftForm(): DraftEditorState {
  return {
    newAddressFlag: false,
    revisedReturnFlag: false,
    balanceBroughtForward: '',
    adjustmentAmount: '',
    adjustmentDescription: '',
    refundChoice: 'NONE',
    gctBeingPaid: '',
    gojSubsidyAmount: '',
    responsibleOfficerName: '',
    responsibleOfficerTitle: '',
    preparerName: '',
    preparerAddress: '',
    preparerTrn: '',
    preparerContactNumber: '',
  }
}

function groupLinesBySection(lines: Form4aDraft['lines']) {
  return lines.reduce<Record<string, Form4aDraft['lines']>>((groups, line) => {
    groups[line.section] = groups[line.section] || []
    groups[line.section].push(line)
    return groups
  }, {})
}

function MetricCard({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{label}</p>
      <p className={`mt-1 font-mono text-sm ${strong ? 'font-bold text-blue-700' : 'font-semibold text-slate-800'}`}>{value}</p>
    </div>
  )
}

function MetricBlock({ label, value, accent = false }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className={`rounded-xl border p-5 shadow-xs ${accent ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 bg-white'}`}>
      <span className={`block text-[10px] font-bold uppercase tracking-wider ${accent ? 'text-slate-400' : 'text-slate-400'}`}>{label}</span>
      <h3 className={`mt-2 text-2xl font-bold ${accent ? 'text-blue-400' : 'text-slate-800'}`}>{value}</h3>
    </div>
  )
}

function IssuePanel({
  title,
  emptyMessage,
  issues,
  tone,
}: {
  title: string
  emptyMessage: string
  issues: TaxFormIssue[]
  tone: 'error' | 'warning'
}) {
  const toneClasses = tone === 'error'
    ? 'border-rose-200 bg-rose-50 text-rose-800'
    : 'border-amber-200 bg-amber-50 text-amber-800'

  return (
    <div className="space-y-2">
      <h5 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{title}</h5>
      {issues.map((issue) => (
        <div key={`${issue.code}-${issue.message}`} className={`rounded-lg border p-3 text-xs ${toneClasses}`}>
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0" />
            <div>
              <p className="font-bold">{issue.message}</p>
              <p className="mt-1 text-[11px]">{issue.recommendedAction}</p>
            </div>
          </div>
        </div>
      ))}
      {issues.length === 0 ? (
        <div className="rounded-lg border border-slate-100 bg-slate-50 p-4 text-xs text-slate-500">
          {emptyMessage}
        </div>
      ) : null}
    </div>
  )
}

function StatusBadge({ label, tone }: { label: string; tone: 'success' | 'warning' | 'error' | 'neutral' }) {
  const classes = tone === 'success'
    ? 'bg-emerald-100 text-emerald-700'
    : tone === 'warning'
      ? 'bg-amber-100 text-amber-700'
      : tone === 'error'
        ? 'bg-rose-100 text-rose-700'
        : 'bg-slate-200 text-slate-700'

  return (
    <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${classes}`}>
      {label}
    </span>
  )
}

function ProvenanceBadge({ provenance }: { provenance: string }) {
  const tone = provenance.includes('MANUAL')
    ? 'warning'
    : provenance.includes('BUSINESS')
      ? 'neutral'
      : provenance.includes('CERTIFICATE')
        ? 'success'
        : 'success'

  return <StatusBadge label={titleCase(provenance)} tone={tone as 'success' | 'warning' | 'neutral'} />
}

function FieldInput({
  label,
  value,
  onChange,
  disabled,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  disabled?: boolean
}) {
  return (
    <label className="block text-xs">
      <span className="mb-1 block font-semibold text-slate-700">{label}</span>
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled}
        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 outline-hidden focus:border-blue-500 disabled:bg-slate-50"
      />
    </label>
  )
}

function TextAreaField({
  label,
  value,
  onChange,
  disabled,
  rows,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  disabled?: boolean
  rows: number
}) {
  return (
    <label className="block text-xs">
      <span className="mb-1 block font-semibold text-slate-700">{label}</span>
      <textarea
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled}
        rows={rows}
        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 outline-hidden focus:border-blue-500 disabled:bg-slate-50"
      />
    </label>
  )
}

function SelectField({
  label,
  value,
  onChange,
  disabled,
  options,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  disabled?: boolean
  options: Array<{ value: string; label: string }>
}) {
  return (
    <label className="block text-xs">
      <span className="mb-1 block font-semibold text-slate-700">{label}</span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled}
        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 outline-hidden focus:border-blue-500 disabled:bg-slate-50"
      >
        {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
    </label>
  )
}

function ReconciliationRow({ check }: { check: TaxFormReconciliationCheck }) {
  const statusClass = check.status === 'FAILED'
    ? 'bg-rose-100 text-rose-700'
    : check.status === 'WARNING'
      ? 'bg-amber-100 text-amber-700'
      : 'bg-emerald-100 text-emerald-700'

  return (
    <div className="rounded-lg border border-slate-100 bg-slate-50 p-3 text-xs">
      <div className="flex items-center justify-between gap-3">
        <p className="font-semibold text-slate-700">{check.label}</p>
        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${statusClass}`}>
          {titleCase(check.status)}
        </span>
      </div>
      <p className="mt-1 text-[11px] text-slate-500">{check.details}</p>
    </div>
  )
}

function renderStatusActions(
  form: GeneratedTaxFormSummary,
  updatingFormId: number | null,
  onUpdate: (formId: number, status: GeneratedTaxFormStatus) => Promise<void>,
) {
  const actions: Array<{ label: string; status: GeneratedTaxFormStatus }> = []

  if (form.status === 'GENERATED') {
    actions.push({ label: 'Approve', status: 'APPROVED' })
  }
  if (form.status === 'APPROVED') {
    actions.push({ label: 'Mark Filed', status: 'FILED' })
  }
  if (form.status !== 'VOIDED' && form.status !== 'FILED' && form.status !== 'SUPERSEDED') {
    actions.push({ label: 'Void', status: 'VOIDED' })
  }

  return actions.map((action) => (
    <button
      key={`${form.id}-${action.status}`}
      type="button"
      onClick={() => void onUpdate(form.id, action.status)}
      disabled={updatingFormId === form.id}
      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
    >
      {updatingFormId === form.id ? 'Updating...' : action.label}
    </button>
  ))
}

function statusTone(status: GeneratedTaxFormStatus) {
  if (status === 'FILED' || status === 'APPROVED' || status === 'GENERATED') {
    return 'success'
  }
  if (status === 'VOIDED' || status === 'GENERATION_FAILED') {
    return 'error'
  }
  return 'warning'
}

function parseInputNumber(value: string) {
  const numeric = Number(value)
  return Number.isFinite(numeric) && numeric > 0 ? numeric : 0
}

function parseNullableInputNumber(value: string) {
  if (!value.trim()) {
    return null
  }
  const numeric = Number(value)
  return Number.isFinite(numeric) ? numeric : null
}
