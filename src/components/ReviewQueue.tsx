import { useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle,
  FileCheck,
  RefreshCw,
  ShieldAlert,
  Tags,
  ThumbsUp,
} from 'lucide-react'
import { api, formatCurrency, titleCase } from '../api'
import type {
  GctInputCreditEligibility,
  GctTransactionCategory,
  ReviewItem,
  SessionUser,
} from '../types'

const taxCategoryOptions = [
  'STANDARD_RATED',
  'TOURISM_RATE',
  'TELECOMMUNICATIONS_RATE',
  'ZERO_RATED',
  'EXEMPT',
]

const transactionCategoryOptions: GctTransactionCategory[] = [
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

const creditEligibilityOptions: GctInputCreditEligibility[] = [
  'ELIGIBLE',
  'INELIGIBLE',
  'PARTIAL',
  'NEEDS_REVIEW',
]

type ReviewQueueProps = {
  user: SessionUser
}

type ReviewSort = 'DATE_DESC' | 'DATE_ASC' | 'ALPHA_ASC' | 'ALPHA_DESC'

type SemanticEditorState = {
  transactionCategory: GctTransactionCategory
  inputCreditEligibility: GctInputCreditEligibility
  importedGoods: boolean
  importedServices: boolean
  capitalGoods: boolean
  taxWithholdingEntity: boolean
  mixedUse: boolean
  verifiedWithholdingCertificate: boolean
  businessUsePercentage: string
  taxableSalesPortion: string
  evidenceText: string
  reviewNotes: string
}

export default function ReviewQueue({ user }: ReviewQueueProps) {
  const [queue, setQueue] = useState<ReviewItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selectedItem, setSelectedItem] = useState<ReviewItem | null>(null)
  const [amount, setAmount] = useState('')
  const [taxCategory, setTaxCategory] = useState('STANDARD_RATED')
  const [customTaxAmount, setCustomTaxAmount] = useState('')
  const [reviewNotes, setReviewNotes] = useState('')
  const [semanticState, setSemanticState] = useState<SemanticEditorState>(() => emptySemanticState())
  const [resolving, setResolving] = useState(false)
  const [savingSemantic, setSavingSemantic] = useState(false)
  const [sortMode, setSortMode] = useState<ReviewSort>('DATE_DESC')

  const sortedQueue = useMemo(() => {
    const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })
    return [...queue].sort((left, right) => {
      if (sortMode === 'ALPHA_ASC' || sortMode === 'ALPHA_DESC') {
        const comparison = collator.compare(left.fileName || '', right.fileName || '')
        return sortMode === 'ALPHA_ASC' ? comparison : -comparison
      }

      const leftDate = Date.parse(left.uploadedAt)
      const rightDate = Date.parse(right.uploadedAt)
      const comparison = (Number.isNaN(leftDate) ? 0 : leftDate) - (Number.isNaN(rightDate) ? 0 : rightDate)
      if (comparison !== 0) {
        return sortMode === 'DATE_ASC' ? comparison : -comparison
      }
      return collator.compare(left.fileName || '', right.fileName || '')
    })
  }, [queue, sortMode])

  useEffect(() => {
    void loadQueue()
  }, [])

  async function loadQueue() {
    setLoading(true)
    setError('')
    try {
      const response = await api.getReviewQueue()
      setQueue(response)
      if (response.length > 0) {
        selectItem(response[0])
      } else {
        setSelectedItem(null)
      }
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to load review queue.')
    } finally {
      setLoading(false)
    }
  }

  function selectItem(item: ReviewItem) {
    setSelectedItem(item)
    setAmount(item.amount != null ? String(item.amount) : '')
    setTaxCategory(item.taxCategory || 'STANDARD_RATED')
    setCustomTaxAmount(item.aiTaxAmount != null ? String(item.aiTaxAmount) : '')
    setReviewNotes('')
    setSemanticState({
      transactionCategory: defaultTransactionCategory(item),
      inputCreditEligibility: 'NEEDS_REVIEW',
      importedGoods: false,
      importedServices: false,
      capitalGoods: false,
      taxWithholdingEntity: false,
      mixedUse: false,
      verifiedWithholdingCertificate: false,
      businessUsePercentage: '',
      taxableSalesPortion: '',
      evidenceText: item.aiSummary || '',
      reviewNotes: '',
    })
  }

  async function handleResolve() {
    if (!selectedItem) {
      return
    }
    setResolving(true)
    setError('')
    try {
      await api.resolveReviewItem(selectedItem.id, {
        amount: Number(amount || 0),
        taxCategory,
        customTaxAmount: customTaxAmount === '' ? null : Number(customTaxAmount),
        reviewNotes,
      })
      removeCurrentItem()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to resolve review item.')
    } finally {
      setResolving(false)
    }
  }

  async function handleSaveSemanticMetadata() {
    if (!selectedItem) {
      return
    }
    setSavingSemantic(true)
    setError('')
    try {
      await api.updateDocumentTaxMetadata(selectedItem.id, {
        transactionCategory: semanticState.transactionCategory,
        inputCreditEligibility: semanticState.inputCreditEligibility,
        importedGoods: semanticState.importedGoods,
        importedServices: semanticState.importedServices,
        capitalGoods: semanticState.capitalGoods,
        taxWithholdingEntity: semanticState.taxWithholdingEntity,
        mixedUse: semanticState.mixedUse,
        verifiedWithholdingCertificate: semanticState.verifiedWithholdingCertificate,
        businessUsePercentage: parseNullableNumber(semanticState.businessUsePercentage),
        taxableSalesPortion: parseNullableNumber(semanticState.taxableSalesPortion),
        evidenceText: semanticState.evidenceText,
        reviewNotes: semanticState.reviewNotes,
      })
      removeCurrentItem()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to save semantic tax metadata.')
    } finally {
      setSavingSemantic(false)
    }
  }

  function removeCurrentItem() {
    if (!selectedItem) {
      return
    }
    const nextQueue = queue.filter((item) => item.id !== selectedItem.id)
    setQueue(nextQueue)
    if (nextQueue.length > 0) {
      selectItem(nextQueue[0])
    } else {
      setSelectedItem(null)
    }
  }

  const canMutate = user.role !== 'AUDITOR'

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-800">Human Confidence Review Queue</h2>
        <p className="text-xs font-medium text-slate-500">
          Correct tax amounts, semantic GCT treatment, and credit eligibility before Form 4A assembly uses the record.
        </p>
      </div>

      {error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-700">{error}</div>
      ) : null}

      {loading ? (
        <div className="flex flex-col items-center justify-center gap-2 py-24">
          <RefreshCw className="h-6 w-6 animate-spin text-blue-500" />
          <span className="font-mono text-xs text-slate-400">Loading pending compliance tasks...</span>
        </div>
      ) : queue.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-16 text-center shadow-xs">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-blue-50 text-blue-600">
            <ThumbsUp className="h-6 w-6" />
          </div>
          <h3 className="mt-4 text-sm font-bold uppercase tracking-wide text-slate-800">Review Queue Clean</h3>
          <p className="mt-1 text-xs text-slate-500">No items are currently flagged for manual correction.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="space-y-3 pr-1 lg:col-span-1">
            <div className="flex items-end justify-between gap-3 border-b border-slate-100 pb-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{queue.length} Pending Actions</span>
              <label className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                <span className="sr-only">Sort review queue</span>
                <select
                  value={sortMode}
                  onChange={(event) => setSortMode(event.target.value as ReviewSort)}
                  className="rounded border border-slate-200 bg-white px-2 py-1 text-[10px] font-bold normal-case tracking-normal text-slate-600 outline-none focus:border-blue-400"
                >
                  <option value="DATE_DESC">Date: newest first</option>
                  <option value="DATE_ASC">Date: oldest first</option>
                  <option value="ALPHA_ASC">Name: A-Z</option>
                  <option value="ALPHA_DESC">Name: Z-A</option>
                </select>
              </label>
            </div>
            {sortedQueue.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => selectItem(item)}
                className={`w-full rounded-xl border p-4 text-left transition ${
                  selectedItem?.id === item.id
                    ? 'border-blue-500 bg-blue-50/10 ring-1 ring-blue-500/20'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <FileCheck className="h-4 w-4 flex-shrink-0 text-slate-400" />
                      <span className="truncate text-xs font-bold text-slate-800">{item.fileName}</span>
                    </div>
                    <p className="mt-2 text-[11px] font-medium leading-relaxed text-slate-500">{item.reviewReason || item.aiSummary || 'Review required.'}</p>
                  </div>
                  <span className="rounded bg-amber-50 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-amber-800">
                    Review
                  </span>
                </div>
              </button>
            ))}
          </div>

          <div className="lg:col-span-2">
            {selectedItem ? (
              <div className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div>
                    <span className="block text-[10px] font-mono uppercase tracking-widest text-slate-400">Review Item {selectedItem.id}</span>
                    <h3 className="mt-0.5 text-xs font-bold uppercase tracking-wider text-slate-800">Verification Workspace</h3>
                  </div>
                  <span className="rounded bg-amber-50 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-amber-800">
                    Pending Review
                  </span>
                </div>

                <div className="rounded-lg border border-slate-150 bg-slate-50 p-3 text-xs">
                  <p className="font-bold text-slate-800">AI Summary</p>
                  <p className="mt-1 leading-relaxed text-slate-600">{selectedItem.aiSummary || 'No summary available.'}</p>
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div className="rounded-xl border border-rose-200 bg-rose-50/10 p-4">
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-rose-800">Current Backend Values</span>
                    <div className="mt-3 space-y-2 text-xs">
                      <div className="flex justify-between"><span className="text-slate-400">Amount</span><span className="font-mono text-rose-700">{formatCurrency(selectedItem.amount)}</span></div>
                      <div className="flex justify-between"><span className="text-slate-400">Declared tax</span><span className="font-mono text-rose-700">{formatCurrency(selectedItem.declaredTaxAmount)}</span></div>
                      <div className="flex justify-between"><span className="text-slate-400">AI tax</span><span className="font-mono text-rose-700">{formatCurrency(selectedItem.aiTaxAmount)}</span></div>
                      <div className="flex justify-between"><span className="text-slate-400">Invoice</span><span className="text-slate-700">{selectedItem.invoiceNumber || 'Not captured'}</span></div>
                    </div>
                  </div>

                  <div className="rounded-xl border border-blue-200 bg-blue-50/10 p-4">
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-blue-800">Tax Amount Resolution</span>
                    <div className="mt-3 space-y-3">
                      <input type="number" step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="Confirmed amount" className="w-full rounded-md border border-slate-200 bg-white p-2 text-xs font-mono" />
                      <select value={taxCategory} onChange={(event) => setTaxCategory(event.target.value)} className="w-full rounded-md border border-slate-200 bg-white p-2 text-xs">
                        {taxCategoryOptions.map((option) => <option key={option} value={option}>{titleCase(option)}</option>)}
                      </select>
                      <input type="number" step="0.01" value={customTaxAmount} onChange={(event) => setCustomTaxAmount(event.target.value)} placeholder="Custom reviewed tax amount" className="w-full rounded-md border border-slate-200 bg-white p-2 text-xs font-mono" />
                      <textarea value={reviewNotes} onChange={(event) => setReviewNotes(event.target.value)} placeholder="Review notes for audit trail" rows={3} className="w-full rounded-md border border-slate-200 bg-white p-2 text-xs" />
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleResolve()}
                      disabled={resolving || !canMutate}
                      className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-6 py-2.5 text-xs font-bold text-white transition hover:bg-blue-700 disabled:opacity-60"
                    >
                      <CheckCircle className={`h-4 w-4 ${resolving ? 'animate-spin' : ''}`} />
                      <span>{resolving ? 'Resolving...' : 'Resolve tax review'}</span>
                    </button>
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5">
                  <div className="mb-4 flex items-center gap-2 border-b border-slate-200 pb-3">
                    <Tags className="h-4 w-4 text-blue-600" />
                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800">Semantic GCT Classification</h4>
                      <p className="text-[10px] text-slate-500">
                        Use this when the business meaning of the document is the real problem, such as import status, mixed use, or withholding treatment.
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <LabeledSelect
                      label="Transaction category"
                      value={semanticState.transactionCategory}
                      onChange={(value) => setSemanticState((current) => ({ ...current, transactionCategory: value as GctTransactionCategory }))}
                      options={transactionCategoryOptions}
                      disabled={!canMutate}
                    />
                    <LabeledSelect
                      label="Credit eligibility"
                      value={semanticState.inputCreditEligibility}
                      onChange={(value) => setSemanticState((current) => ({ ...current, inputCreditEligibility: value as GctInputCreditEligibility }))}
                      options={creditEligibilityOptions}
                      disabled={!canMutate}
                    />
                    <BooleanGrid
                      items={[
                        { label: 'Imported goods', value: semanticState.importedGoods, onChange: (value) => setSemanticState((current) => ({ ...current, importedGoods: value })) },
                        { label: 'Imported services', value: semanticState.importedServices, onChange: (value) => setSemanticState((current) => ({ ...current, importedServices: value })) },
                        { label: 'Capital goods', value: semanticState.capitalGoods, onChange: (value) => setSemanticState((current) => ({ ...current, capitalGoods: value })) },
                        { label: 'Tax withholding entity', value: semanticState.taxWithholdingEntity, onChange: (value) => setSemanticState((current) => ({ ...current, taxWithholdingEntity: value })) },
                        { label: 'Mixed use', value: semanticState.mixedUse, onChange: (value) => setSemanticState((current) => ({ ...current, mixedUse: value })) },
                        { label: 'Verified withholding certificate', value: semanticState.verifiedWithholdingCertificate, onChange: (value) => setSemanticState((current) => ({ ...current, verifiedWithholdingCertificate: value })) },
                      ]}
                      disabled={!canMutate}
                    />
                    <div className="space-y-3">
                      <LabeledInput
                        label="Business-use percentage"
                        value={semanticState.businessUsePercentage}
                        onChange={(value) => setSemanticState((current) => ({ ...current, businessUsePercentage: value }))}
                        disabled={!canMutate}
                      />
                      <LabeledInput
                        label="Taxable-sales portion"
                        value={semanticState.taxableSalesPortion}
                        onChange={(value) => setSemanticState((current) => ({ ...current, taxableSalesPortion: value }))}
                        disabled={!canMutate}
                      />
                    </div>
                    <div className="md:col-span-2">
                      <LabeledTextArea
                        label="Evidence or rationale"
                        value={semanticState.evidenceText}
                        onChange={(value) => setSemanticState((current) => ({ ...current, evidenceText: value }))}
                        disabled={!canMutate}
                        rows={4}
                      />
                    </div>
                    <div className="md:col-span-2">
                      <LabeledTextArea
                        label="Semantic review notes"
                        value={semanticState.reviewNotes}
                        onChange={(value) => setSemanticState((current) => ({ ...current, reviewNotes: value }))}
                        disabled={!canMutate}
                        rows={3}
                      />
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleSaveSemanticMetadata()}
                    disabled={savingSemantic || !canMutate}
                    className="mt-4 flex items-center justify-center gap-2 rounded-lg border border-slate-900 bg-slate-900 px-6 py-2.5 text-xs font-bold text-white transition hover:bg-slate-800 disabled:opacity-60"
                  >
                    {savingSemantic ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Tags className="h-4 w-4" />}
                    <span>{savingSemantic ? 'Saving metadata...' : 'Save semantic classification'}</span>
                  </button>
                </div>

                {!canMutate ? (
                  <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                    <ShieldAlert className="mt-0.5 h-4 w-4 flex-shrink-0" />
                    <span>Auditor accounts can inspect review items, but resolution and semantic corrections must be completed by an admin or client user.</span>
                  </div>
                ) : null}

                <div className="flex items-center gap-1.5 text-xs text-slate-500">
                  <AlertTriangle className="h-4 w-4 text-slate-400" />
                  <span>Every resolution path here feeds the audit trail and downstream Form 4A line mapping.</span>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      )}
    </div>
  )
}

function emptySemanticState(): SemanticEditorState {
  return {
    transactionCategory: 'OTHER',
    inputCreditEligibility: 'NEEDS_REVIEW',
    importedGoods: false,
    importedServices: false,
    capitalGoods: false,
    taxWithholdingEntity: false,
    mixedUse: false,
    verifiedWithholdingCertificate: false,
    businessUsePercentage: '',
    taxableSalesPortion: '',
    evidenceText: '',
    reviewNotes: '',
  }
}

function defaultTransactionCategory(item: ReviewItem): GctTransactionCategory {
  if (item.taxCategory === 'ZERO_RATED') {
    return 'ZERO_RATED_SUPPLY'
  }
  if (item.taxCategory === 'EXEMPT') {
    return 'EXEMPT_SUPPLY'
  }
  return 'OTHER'
}

function parseNullableNumber(value: string) {
  if (!value.trim()) {
    return null
  }
  const numeric = Number(value)
  return Number.isFinite(numeric) ? numeric : null
}

function LabeledSelect({
  label,
  value,
  onChange,
  options,
  disabled,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  options: string[]
  disabled?: boolean
}) {
  return (
    <label className="block text-xs">
      <span className="mb-1 block font-semibold text-slate-700">{label}</span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled}
        className="w-full rounded-md border border-slate-200 bg-white p-2 text-xs disabled:bg-slate-50"
      >
        {options.map((option) => <option key={option} value={option}>{titleCase(option)}</option>)}
      </select>
    </label>
  )
}

function LabeledInput({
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
        className="w-full rounded-md border border-slate-200 bg-white p-2 text-xs disabled:bg-slate-50"
      />
    </label>
  )
}

function LabeledTextArea({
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
        className="w-full rounded-md border border-slate-200 bg-white p-2 text-xs disabled:bg-slate-50"
      />
    </label>
  )
}

function BooleanGrid({
  items,
  disabled,
}: {
  items: Array<{ label: string; value: boolean; onChange: (value: boolean) => void }>
  disabled?: boolean
}) {
  return (
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
      {items.map((item) => (
        <label key={item.label} className="flex items-center gap-2 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700">
          <input type="checkbox" checked={item.value} onChange={(event) => item.onChange(event.target.checked)} disabled={disabled} />
          <span>{item.label}</span>
        </label>
      ))}
    </div>
  )
}
