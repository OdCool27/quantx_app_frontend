import { useEffect, useMemo, useState } from 'react'
import {
  CheckCircle,
  Download,
  Eye,
  FileText,
  Grid,
  List,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import { api, formatCurrency, formatDate, formatDateTime, formatNumber, titleCase } from '../api'
import type { DocumentAccessResponse, DocumentRecord, DocumentUploadResponse, DocumentUploadSummary, SessionUser } from '../types'

type CloudStackProps = {
  user: SessionUser
  onNavigateToReview: () => void
  highlightId?: string
}

type DraftState = {
  classification: string
  documentCategory: string
  tags: string
}

const initialDraft: DraftState = {
  classification: 'EXPENSE',
  documentCategory: '',
  tags: '',
}

export default function CloudStack({ onNavigateToReview, highlightId }: CloudStackProps) {
  const [documents, setDocuments] = useState<DocumentRecord[]>([])
  const [uploads, setUploads] = useState<DocumentUploadSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [uploading, setUploading] = useState(false)
  const [uploadResult, setUploadResult] = useState<DocumentUploadResponse | null>(null)
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [uploadMode, setUploadMode] = useState<'SOURCE_DOCUMENT' | 'FINANCIAL_DATASET'>('SOURCE_DOCUMENT')
  const [classificationOverride, setClassificationOverride] = useState('')
  const [viewMode, setViewMode] = useState<'LIST' | 'GRID'>('LIST')
  const [searchQuery, setSearchQuery] = useState('')
  const [filter, setFilter] = useState('ALL')
  const [selectedDocument, setSelectedDocument] = useState<DocumentRecord | null>(null)
  const [draft, setDraft] = useState<DraftState>(initialDraft)
  const [saving, setSaving] = useState(false)
  const [previewAccess, setPreviewAccess] = useState<DocumentAccessResponse | null>(null)
  const [previewLoading, setPreviewLoading] = useState(false)

  useEffect(() => {
    void loadDocuments()
  }, [])

  useEffect(() => {
    if (!highlightId || documents.length === 0) {
      return
    }
    const target = documents.find((document) => String(document.id) === highlightId)
    if (target) {
      openProperties(target)
    }
  }, [highlightId, documents])

  async function loadDocuments() {
    setLoading(true)
    setError('')
    try {
      const [response, uploadResponse] = await Promise.all([api.getDocuments(), api.getDocumentUploads()])
      setDocuments(response)
      setUploads(uploadResponse)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to load documents.')
    } finally {
      setLoading(false)
    }
  }

  function openProperties(document: DocumentRecord) {
    setSelectedDocument(document)
    setDraft({
      classification: document.classification || 'EXPENSE',
      documentCategory: document.documentCategory || '',
      tags: document.tags.join(', '),
    })
  }

  async function handleUploadSubmit(event: React.FormEvent) {
    event.preventDefault()
    if (!selectedFile) {
      setError('Choose a file before uploading.')
      return
    }

    setUploading(true)
    setError('')

    try {
      const response = await api.uploadDocument({
        file: selectedFile,
        uploadMode,
        classificationOverride: uploadMode === 'SOURCE_DOCUMENT' ? classificationOverride : undefined,
      })
      setSelectedFile(null)
      setClassificationOverride('')
      setUploadMode('SOURCE_DOCUMENT')
      setUploadResult(response)
      await loadDocuments()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Upload failed.')
    } finally {
      setUploading(false)
    }
  }

  async function handleSaveDocument() {
    if (!selectedDocument) {
      return
    }
    setSaving(true)
    setError('')
    try {
      const updated = await api.updateDocument(selectedDocument.id, draft)
      setDocuments((current) => current.map((document) => (document.id === updated.id ? updated : document)))
      setSelectedDocument(updated)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to save document metadata.')
    } finally {
      setSaving(false)
    }
  }

  async function handleDeleteUpload(upload: Pick<DocumentUploadSummary, 'representativeDocumentId' | 'sourceFileName' | 'recordCount'>) {
    if (!window.confirm(`Delete the entire upload "${upload.sourceFileName}"? This removes all ${upload.recordCount} records created from this upload and related tax data.`)) {
      return
    }
    try {
      await api.deleteDocumentUpload(upload.representativeDocumentId)
      setSelectedDocument(null)
      setPreviewAccess(null)
      await loadDocuments()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to delete upload.')
    }
  }

  async function handlePreview(document: DocumentRecord) {
    setSelectedDocument(document)
    setPreviewLoading(true)
    try {
      const access = await api.getDocumentAccess(document.id)
      setPreviewAccess(access)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to load preview access.')
    } finally {
      setPreviewLoading(false)
    }
  }

  const filteredDocuments = useMemo(() => (
    documents.filter((document) => {
      const text = [
        document.fileName,
        document.vendorName,
        document.invoiceNumber,
        document.classification,
        document.documentType,
      ].filter(Boolean).join(' ').toLowerCase()
      const matchesSearch = text.includes(searchQuery.toLowerCase())
      const matchesFilter = filter === 'ALL'
        || document.reviewStatus === filter
        || document.classification === filter
        || document.documentType === filter
      return matchesSearch && matchesFilter
    })
  ), [documents, filter, searchQuery])

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-800">CloudStack Ingestion Engine</h2>
        <p className="text-xs font-medium text-slate-500">
          Live document intake, dataset imports, signed previews, and metadata control using the current backend.
        </p>
      </div>

      {error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-700">{error}</div>
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-4">
        <div className="lg:col-span-1">
          <form onSubmit={handleUploadSubmit} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center gap-2">
              <Upload className="h-5 w-5 text-blue-600" />
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">Upload Pipeline</h3>
                <p className="text-[10px] text-slate-400">Source docs and financial datasets</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {([
                { value: 'SOURCE_DOCUMENT', label: 'Single document' },
                { value: 'FINANCIAL_DATASET', label: 'Dataset import' },
              ] as const).map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setUploadMode(option.value)}
                  className={`rounded-xl border p-3 text-left text-xs font-semibold transition ${
                    uploadMode === option.value
                      ? 'border-blue-500 bg-blue-50/20 text-blue-700'
                      : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>

            <input
              type="file"
              accept={uploadMode === 'SOURCE_DOCUMENT' ? '.pdf,image/*' : '.csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}
              onChange={(event) => setSelectedFile(event.target.files?.[0] || null)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 p-2 text-xs"
            />

            {uploadMode === 'SOURCE_DOCUMENT' ? (
              <select
                value={classificationOverride}
                onChange={(event) => setClassificationOverride(event.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white p-2 text-xs"
              >
                <option value="">Auto-detect classification</option>
                <option value="INCOME">Force income</option>
                <option value="EXPENSE">Force expense</option>
              </select>
            ) : null}

            <p className="text-[11px] text-slate-500">
              {selectedFile ? `Selected file: ${selectedFile.name}` : 'Choose a file to upload into CloudStack.'}
            </p>

            <button
              type="submit"
              disabled={uploading}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 py-2.5 text-xs font-bold text-white transition hover:bg-blue-700 disabled:opacity-60"
            >
              {uploading ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
              <span>{uploading ? 'Uploading...' : 'Send to CloudStack'}</span>
            </button>
          </form>

          {uploadResult?.importSummary ? (
            <div className="mt-4 rounded-xl border border-slate-200 bg-white p-4 text-xs shadow-xs">
              <p className="font-bold text-slate-800">Latest import summary</p>
              <p className="mt-1 text-slate-500">{uploadResult.message}</p>
              <div className="mt-3 grid grid-cols-2 gap-2 text-[11px]">
                <div className="rounded-lg bg-slate-50 p-2">Total {uploadResult.importSummary.totalRecords}</div>
                <div className="rounded-lg bg-slate-50 p-2">Imported {uploadResult.importSummary.successfullyImported}</div>
                <div className="rounded-lg bg-slate-50 p-2">Income {uploadResult.importSummary.incomeRecords}</div>
                <div className="rounded-lg bg-slate-50 p-2">Expense {uploadResult.importSummary.expenseRecords}</div>
              </div>
            </div>
          ) : null}

          <div className="mt-4 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-bold text-slate-800">Uploaded files</p>
                <p className="mt-1 text-[10px] text-slate-400">Manage complete uploads, including dataset rows.</p>
              </div>
              <span className="rounded-full bg-slate-100 px-2 py-1 text-[10px] font-bold text-slate-500">{uploads.length}</span>
            </div>
            <div className="mt-3 max-h-72 space-y-2 overflow-y-auto">
              {uploads.length === 0 ? <p className="text-[11px] text-slate-400">No uploads yet.</p> : uploads.map((upload) => (
                <div key={upload.representativeDocumentId} className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50 p-2">
                  <div className="min-w-0">
                    <p className="truncate text-[11px] font-semibold text-slate-700">{upload.sourceFileName}</p>
                    <p className="text-[10px] text-slate-400">{upload.uploadType === 'FINANCIAL_DATASET' ? 'Dataset' : 'Source document'} · {upload.recordCount} record{upload.recordCount === 1 ? '' : 's'}</p>
                  </div>
                  <button type="button" onClick={() => void handleDeleteUpload(upload)} className="flex-shrink-0 rounded p-1 text-rose-400 hover:bg-rose-50 hover:text-rose-700" title="Delete entire upload">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white shadow-xs lg:col-span-3">
          <div className="flex flex-col gap-4 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <select value={filter} onChange={(event) => setFilter(event.target.value)} className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600">
                <option value="ALL">All records</option>
                <option value="PENDING_REVIEW">Pending review</option>
                <option value="HUMAN_REVIEWED">Human reviewed</option>
                <option value="PROCESSED">Processed</option>
                <option value="INCOME">Income</option>
                <option value="EXPENSE">Expense</option>
              </select>
              <span className="font-mono text-[11px] font-semibold text-slate-400">
                {filteredDocuments.length} of {documents.length} items
              </span>
            </div>

            <div className="flex items-center gap-3">
              <div className="relative">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  placeholder="Search CloudStack..."
                  className="rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs outline-hidden focus:border-blue-500 focus:bg-white"
                />
                <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
              </div>
              <div className="flex rounded-lg border border-slate-200 bg-slate-50 p-1">
                <button type="button" onClick={() => setViewMode('LIST')} className={`rounded p-1 ${viewMode === 'LIST' ? 'bg-white text-slate-800 shadow-xs' : 'text-slate-400'}`}>
                  <List className="h-4 w-4" />
                </button>
                <button type="button" onClick={() => setViewMode('GRID')} className={`rounded p-1 ${viewMode === 'GRID' ? 'bg-white text-slate-800 shadow-xs' : 'text-slate-400'}`}>
                  <Grid className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>

          {loading ? (
            <div className="flex flex-col items-center justify-center gap-2 py-20">
              <RefreshCw className="h-6 w-6 animate-spin text-blue-500" />
              <span className="font-mono text-xs text-slate-400">Loading CloudStack vault...</span>
            </div>
          ) : filteredDocuments.length === 0 ? (
            <div className="py-16 text-center">
              <FileText className="mx-auto h-8 w-8 text-slate-300" />
              <h4 className="mt-3 text-xs font-bold text-slate-700">No matching records</h4>
              <p className="mt-1 text-[11px] text-slate-400">
                This backend does not seed transaction records. Upload a source document or a CSV/XLSX dataset to populate the workspace.
              </p>
            </div>
          ) : viewMode === 'LIST' ? (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/50 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    <th className="px-4 py-3">File</th>
                    <th className="px-4 py-3">Vendor</th>
                    <th className="px-4 py-3">Class</th>
                    <th className="px-4 py-3">Invoice Date</th>
                    <th className="px-4 py-3 text-right">Amount</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredDocuments.map((document) => (
                    <tr key={document.id} className="hover:bg-slate-50/70">
                      <td className="max-w-xs px-4 py-3 font-semibold text-slate-700">
                        <div className="flex items-center gap-2">
                          <FileText className="h-4 w-4 flex-shrink-0 text-blue-600" />
                          <span className="truncate">{document.fileName}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-600">{document.vendorName || 'Not captured'}</td>
                      <td className="px-4 py-3">
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-bold text-slate-600">
                          {titleCase(document.classification || document.documentType)}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-500">{formatDate(document.invoiceDate)}</td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-slate-800">{formatCurrency(document.amount)}</td>
                      <td className="px-4 py-3">
                        <span className={`rounded px-1.5 py-0.5 text-[9px] font-bold ${
                          document.reviewStatus === 'PENDING_REVIEW'
                            ? 'bg-amber-100 text-amber-800'
                            : document.reviewStatus === 'HUMAN_REVIEWED'
                              ? 'bg-sky-100 text-sky-800'
                              : 'bg-blue-100 text-blue-800'
                        }`}>
                          {titleCase(document.reviewStatus || 'processed')}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-center gap-1">
                          <button type="button" onClick={() => void handlePreview(document)} className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700">
                            <Eye className="h-4 w-4" />
                          </button>
                          <button type="button" onClick={() => openProperties(document)} className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700">
                            <SlidersHorizontal className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 p-4 sm:grid-cols-2 xl:grid-cols-3">
              {filteredDocuments.map((document) => (
                <div key={document.id} className="group rounded-xl border border-slate-200 bg-white p-4 transition hover:border-blue-400 hover:shadow-md">
                  <div className="flex items-start justify-between">
                    <div className="flex h-9 w-9 items-center justify-center rounded bg-slate-50 text-blue-600">
                      <FileText className="h-5 w-5" />
                    </div>
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-bold text-slate-600">{titleCase(document.reviewStatus || 'processed')}</span>
                  </div>
                  <div className="mt-3.5">
                    <h4 className="truncate text-xs font-bold text-slate-700">{document.fileName}</h4>
                    <p className="mt-0.5 text-[10px] text-slate-400">{document.vendorName || 'Unknown vendor'}</p>
                  </div>
                  <div className="mt-3 flex items-center justify-between border-t border-slate-50 pt-3">
                    <div>
                      <span className="block text-[9px] font-semibold uppercase text-slate-400">Amount</span>
                      <span className="mt-1 block font-mono text-xs font-extrabold text-slate-800">{formatCurrency(document.amount)}</span>
                    </div>
                    <div className="text-right">
                      <span className="block text-[9px] font-semibold uppercase text-slate-400">AI confidence</span>
                      <span className="mt-1 block font-mono text-xs font-bold text-slate-700">{formatNumber(document.aiConfidenceScore)}%</span>
                    </div>
                  </div>
                  <div className="mt-3 flex items-center gap-2">
                    <button type="button" onClick={() => void handlePreview(document)} className="flex-1 rounded-lg border border-slate-200 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">Preview</button>
                    <button type="button" onClick={() => openProperties(document)} className="flex-1 rounded-lg border border-slate-200 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">Edit</button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4 text-xs shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-bold text-slate-800">Manual review routing</p>
            <p className="mt-1 text-slate-500">Items marked pending review are forwarded to the Review Queue with live backend status.</p>
          </div>
          <button type="button" onClick={onNavigateToReview} className="rounded-lg bg-slate-900 px-3 py-2 font-bold text-white hover:bg-slate-800">
            Open Review Queue
          </button>
        </div>
      </div>

      {selectedDocument ? (
        <div className="fixed inset-y-0 right-0 z-50 w-96 border-l border-slate-200 bg-white shadow-2xl">
          <div className="flex h-16 items-center justify-between border-b border-slate-100 px-6">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">Document Properties</h3>
            <button type="button" onClick={() => setSelectedDocument(null)} className="text-slate-400 hover:text-slate-600">
              <X className="h-5 w-5" />
            </button>
          </div>
          <div className="h-[calc(100vh-64px)] space-y-6 overflow-y-auto p-6">
            <div>
              <span className="block text-[9px] font-mono uppercase tracking-widest text-slate-400">Asset ID: {selectedDocument.id}</span>
              <h4 className="mt-1 text-xs font-bold leading-tight text-slate-800">{selectedDocument.fileName}</h4>
              <p className="mt-1 text-[10px] font-semibold text-slate-500">{formatDateTime(selectedDocument.uploadedAt)}</p>
            </div>

            <div className="rounded-xl border border-slate-150 bg-slate-50 p-4">
              <h5 className="mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">Metadata Update</h5>
              <div className="space-y-3">
                <select value={draft.classification} onChange={(event) => setDraft((current) => ({ ...current, classification: event.target.value }))} className="w-full rounded-md border border-slate-200 bg-white p-2 text-xs font-semibold text-slate-700">
                  <option value="INCOME">Income</option>
                  <option value="EXPENSE">Expense</option>
                </select>
                <input value={draft.documentCategory} onChange={(event) => setDraft((current) => ({ ...current, documentCategory: event.target.value }))} placeholder="Document category" className="w-full rounded-md border border-slate-200 bg-white p-2 text-xs" />
                <input value={draft.tags} onChange={(event) => setDraft((current) => ({ ...current, tags: event.target.value }))} placeholder="Comma-separated tags" className="w-full rounded-md border border-slate-200 bg-white p-2 text-xs" />
                <button type="button" onClick={() => void handleSaveDocument()} disabled={saving} className="flex w-full items-center justify-center gap-1.5 rounded bg-blue-600 py-2 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-60">
                  <CheckCircle className="h-3.5 w-3.5" />
                  <span>{saving ? 'Saving...' : 'Save Metadata'}</span>
                </button>
              </div>
            </div>

            <div className="space-y-2.5 text-xs font-medium">
              <div className="flex justify-between border-b border-slate-100 pb-1.5"><span className="text-slate-400">Vendor</span><span className="text-slate-700">{selectedDocument.vendorName || 'Not captured'}</span></div>
              <div className="flex justify-between border-b border-slate-100 pb-1.5"><span className="text-slate-400">Invoice number</span><span className="text-slate-700">{selectedDocument.invoiceNumber || 'Not captured'}</span></div>
              <div className="flex justify-between border-b border-slate-100 pb-1.5"><span className="text-slate-400">Invoice date</span><span className="text-slate-700">{formatDate(selectedDocument.invoiceDate)}</span></div>
              <div className="flex justify-between border-b border-slate-100 pb-1.5"><span className="text-slate-400">Amount</span><span className="font-mono text-slate-800">{formatCurrency(selectedDocument.amount)}</span></div>
              <div className="flex justify-between border-b border-slate-100 pb-1.5"><span className="text-slate-400">AI tax amount</span><span className="font-mono text-blue-700">{formatCurrency(selectedDocument.aiTaxAmount)}</span></div>
              <div className="flex justify-between border-b border-slate-100 pb-1.5"><span className="text-slate-400">Detected tax category</span><span className="text-slate-700">{titleCase(selectedDocument.detectedTaxCategory || selectedDocument.taxCategory)}</span></div>
              <div className="flex justify-between border-b border-slate-100 pb-1.5"><span className="text-slate-400">Review status</span><span className="text-slate-700">{titleCase(selectedDocument.reviewStatus)}</span></div>
            </div>

            <div className="flex gap-2 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => {
                  if (previewAccess?.downloadUrl) {
                    window.open(previewAccess.downloadUrl, '_blank', 'noopener,noreferrer')
                  }
                }}
                className="flex flex-1 items-center justify-center gap-1 rounded border border-slate-200 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Download className="h-4 w-4" />
                Download
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {previewAccess ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs">
          <div className="w-[70rem] rounded-xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex h-14 items-center justify-between border-b border-slate-100 px-6">
              <div className="flex items-center gap-2">
                <FileText className="h-5 w-5 text-blue-600" />
                <span className="max-w-[30rem] truncate text-xs font-bold uppercase tracking-wider text-slate-800">
                  {selectedDocument?.fileName}
                </span>
              </div>
              <button type="button" onClick={() => setPreviewAccess(null)} className="text-slate-400 hover:text-slate-600">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="border-b border-slate-800 bg-slate-900 p-3 text-[10px] font-mono text-slate-300">
              {previewLoading ? 'Resolving signed preview URL...' : previewAccess.previewUrl}
            </div>

            <div className="h-[32rem] bg-slate-100 p-4">
              {previewLoading ? (
                <div className="flex h-full flex-col items-center justify-center gap-2">
                  <RefreshCw className="h-6 w-6 animate-spin text-blue-600" />
                  <span className="font-mono text-xs text-slate-500">Preparing live preview...</span>
                </div>
              ) : (
                <iframe title="Document preview" src={previewAccess.previewUrl} className="h-full w-full rounded-lg border border-slate-200 bg-white" />
              )}
            </div>

            <div className="flex items-center justify-end gap-3 border-t border-slate-100 bg-slate-50 px-6 py-3">
              <button type="button" onClick={() => window.open(previewAccess.previewUrl, '_blank', 'noopener,noreferrer')} className="rounded border border-slate-200 px-4 py-1.5 text-xs font-semibold text-slate-700 hover:bg-white">
                <Eye className="mr-1 inline h-4 w-4" />
                Open in New Tab
              </button>
              <button type="button" onClick={() => window.open(previewAccess.downloadUrl, '_blank', 'noopener,noreferrer')} className="rounded bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white hover:bg-slate-800">
                <Download className="mr-1 inline h-4 w-4" />
                Download
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
