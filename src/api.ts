import type {
  ApiMode,
  AuditLog,
  AuthResponse,
  Business,
  BusinessGctProfile,
  CertificateSummary,
  DashboardSummary,
  DocumentAccessResponse,
  DocumentRecord,
  DocumentUploadSummary,
  DocumentUploadResponse,
  Form4aDraft,
  Form4aLineSource,
  Form4aValidation,
  GctInputCreditEligibility,
  GctRefundChoice,
  GctSpecialFormType,
  GctTransactionCategory,
  ManagedUser,
  PlatformOverview,
  ReviewItem,
  SearchResults,
  SessionUser,
  SubscriptionPlan,
  TaxBreakdownResponse,
  TaxCreditLedgerEntry,
  TaxComparisonResponse,
  TaxFormPreview,
  GeneratedTaxFormSummary,
  GeneratedTaxFormStatus,
  TaxRule,
} from './types'

const TOKEN_KEY = 'quantx.token'

function normalizeApiBaseUrl(value: string | undefined) {
  const raw = String(value ?? '/api').trim()
  const normalized = raw.replace(/\/+$/, '')
  if (!normalized || normalized === '/') {
    return '/api'
  }
  if (normalized.endsWith('/api')) {
    return normalized
  }
  return `${normalized}/api`
}

const API_BASE = normalizeApiBaseUrl(import.meta.env.VITE_API_BASE_URL)
const READ_TIMEOUT_MS = Number(import.meta.env.VITE_API_TIMEOUT_MS || 20000)
const DEFAULT_TIMEOUT_MS = Number.isFinite(READ_TIMEOUT_MS) && READ_TIMEOUT_MS > 0 ? READ_TIMEOUT_MS : 20000

type StatusCallback = (mode: ApiMode) => void
type HttpMethod = 'GET' | 'POST' | 'PUT' | 'DELETE'

type ReportingFilter = {
  periodType: 'MONTH' | 'QUARTER' | 'OVERALL'
  year?: number
  periodValue?: number
}

type RequestOptions = {
  method?: HttpMethod
  body?: BodyInit | null
  isMultipart?: boolean
  expectBlob?: boolean
  timeoutMs?: number
}

function buildQuery(filter?: ReportingFilter, businessId?: number) {
  const params = new URLSearchParams()
  if (filter) {
    params.set('periodType', filter.periodType)
  }
  if (filter?.year != null) {
    params.set('year', String(filter.year))
  }
  if (filter?.periodValue != null) {
    params.set('periodValue', String(filter.periodValue))
  }
  if (businessId != null) {
    params.set('businessId', String(businessId))
  }
  const query = params.toString()
  return query ? `?${query}` : ''
}

function parseNumber(value: unknown) {
  if (value == null || value === '') {
    return null
  }
  const numeric = Number(value)
  return Number.isFinite(numeric) ? numeric : null
}

function extractFileName(contentDisposition: string | null) {
  const match = /filename="?([^";]+)"?/i.exec(contentDisposition || '')
  return match?.[1] || 'quantx-download'
}

class ApiClient {
  private mode: ApiMode = 'OFFLINE'
  private token = window.localStorage.getItem(TOKEN_KEY)
  private callbacks: StatusCallback[] = []

  getMode() {
    return this.mode
  }

  getToken() {
    return this.token
  }

  hasToken() {
    return Boolean(this.token)
  }

  registerStatusChange(callback: StatusCallback) {
    this.callbacks.push(callback)
    callback(this.mode)
  }

  private setMode(mode: ApiMode) {
    if (this.mode === mode) {
      return
    }
    this.mode = mode
    this.callbacks.forEach((callback) => callback(mode))
  }

  private setToken(token: string | null) {
    this.token = token
    if (token) {
      window.localStorage.setItem(TOKEN_KEY, token)
    } else {
      window.localStorage.removeItem(TOKEN_KEY)
    }
  }

  logout() {
    this.setToken(null)
  }

  private async fetchWithTimeout(input: string, init: RequestInit, timeoutMs = DEFAULT_TIMEOUT_MS) {
    const controller = new AbortController()
    const timeoutId = window.setTimeout(() => controller.abort(), timeoutMs)

    try {
      return await fetch(input, {
        ...init,
        signal: controller.signal,
      })
    } finally {
      window.clearTimeout(timeoutId)
    }
  }

  private async request<T>(path: string, options: RequestOptions = {}): Promise<T> {
    const headers: HeadersInit = {}
    const isAuthRequest = path === '/auth/login' || path.startsWith('/auth/login?')
    if (this.token && !isAuthRequest) {
      headers.Authorization = `Bearer ${this.token}`
    }
    if (!options.isMultipart && options.body != null) {
      headers['Content-Type'] = 'application/json'
    }

    try {
      const response = await this.fetchWithTimeout(`${API_BASE}${path}`, {
        method: options.method || 'GET',
        headers,
        body: options.body ?? null,
      }, options.timeoutMs)

      if (response.status === 401 || response.status === 403) {
        this.logout()
      }

      if (!response.ok) {
        const contentType = response.headers.get('content-type') || ''
        const payload = contentType.includes('application/json')
          ? await response.json().catch(() => null)
          : await response.text().catch(() => '')
        const message = typeof payload === 'string'
          ? payload
          : payload?.message || `Request failed with status ${response.status}`
        throw new Error(message)
      }

      this.setMode('LIVE')

      if (options.expectBlob) {
        return {
          blob: await response.blob(),
          fileName: extractFileName(response.headers.get('content-disposition')),
        } as T
      }

      if (response.status === 204) {
        return null as T
      }

      const contentType = response.headers.get('content-type') || ''
      if (!contentType.includes('application/json')) {
        return null as T
      }

      return await response.json()
    } catch (error) {
      this.setMode('OFFLINE')
      throw error
    }
  }

  async pingBackend() {
    try {
      await this.request<PlatformOverview>('/health', { timeoutMs: 12000 })
      return { success: true, message: 'Backend connection restored successfully.' }
    } catch (error) {
      return {
        success: false,
        message: error instanceof Error ? error.message : 'Unable to reach the backend.',
      }
    }
  }

  async getPlatform() {
    return this.request<PlatformOverview>('/health', { timeoutMs: 12000 })
  }

  async login(email: string, password: string) {
    this.setToken(null)
    const response = await this.request<AuthResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
      timeoutMs: 25000,
    })
    this.setToken(response.token)
    return response
  }

  async getMe() {
    return this.request<SessionUser>('/auth/me', { timeoutMs: 25000 })
  }

  async updateMe(payload: {
    fullName: string
    email: string
    currentPassword?: string
    newPassword?: string
  }) {
    return this.request<SessionUser>('/auth/me', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  }

  async getDashboardSummary(filter: ReportingFilter) {
    return this.request<DashboardSummary>(`/dashboard/summary${buildQuery(filter)}`)
  }

  async getTaxComparison(filter: ReportingFilter) {
    return this.request<TaxComparisonResponse>(`/dashboard/tax-comparison${buildQuery(filter)}`)
  }

  async triggerAiAnalysis(filter: ReportingFilter) {
    return this.request<DashboardSummary>(`/dashboard/analysis${buildQuery(filter)}`, {
      method: 'POST',
    })
  }

  async getDocuments() {
    return this.request<DocumentRecord[]>('/documents')
  }

  async getDocumentUploads() {
    return this.request<DocumentUploadSummary[]>('/documents/uploads')
  }

  async uploadDocument(payload: {
    file: File
    uploadMode: 'SOURCE_DOCUMENT' | 'FINANCIAL_DATASET'
    classificationOverride?: string
  }) {
    const formData = new FormData()
    formData.set('file', payload.file)
    formData.set('uploadMode', payload.uploadMode)
    if (payload.classificationOverride) {
      formData.set('classificationOverride', payload.classificationOverride)
    }
    return this.request<DocumentUploadResponse>('/documents', {
      method: 'POST',
      body: formData,
      isMultipart: true,
      timeoutMs: payload.uploadMode === 'FINANCIAL_DATASET' ? 300000 : 45000,
    })
  }

  async getDocumentAccess(documentId: number) {
    return this.request<DocumentAccessResponse>(`/documents/${documentId}/access`)
  }

  async updateDocument(documentId: number, payload: {
    classification: string | null
    documentCategory: string
    tags: string
  }) {
    return this.request<DocumentRecord>(`/documents/${documentId}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    })
  }

  async deleteDocument(documentId: number) {
    return this.request<void>(`/documents/${documentId}`, {
      method: 'DELETE',
    })
  }

  async deleteDocumentUpload(documentId: number) {
    return this.request<void>(`/documents/uploads/${documentId}`, {
      method: 'DELETE',
      timeoutMs: 300000,
    })
  }

  async getReviewQueue() {
    return this.request<ReviewItem[]>('/taxflow/review-queue')
  }

  async resolveReviewItem(documentId: number, payload: {
    amount: number
    taxCategory: string
    customTaxAmount: number | null
    reviewNotes: string
  }) {
    return this.request<ReviewItem>(`/taxflow/review-queue/${documentId}/resolve`, {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  }

  async getTaxRules() {
    return this.request<TaxRule[]>('/tax-rules')
  }

  async updateTaxRule(ruleId: number, payload: TaxRule) {
    return this.request<TaxRule>(`/tax-rules/${ruleId}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    })
  }

  async getCertificates(businessId?: number) {
    return this.request<CertificateSummary[]>(`/taxflow/certificates${buildQuery(undefined, businessId)}`)
  }

  async uploadCertificate(file: File, businessId?: number) {
    const formData = new FormData()
    formData.set('file', file)
    return this.request<CertificateSummary>(`/taxflow/certificates${buildQuery(undefined, businessId)}`, {
      method: 'POST',
      body: formData,
      isMultipart: true,
      timeoutMs: 45000,
    })
  }

  async getCertificateAccess(certificateId: number, businessId?: number) {
    return this.request<DocumentAccessResponse>(`/taxflow/certificates/${certificateId}/access${buildQuery(undefined, businessId)}`)
  }

  async getBusinesses() {
    return this.request<Business[]>('/businesses')
  }

  async createBusiness(payload: Omit<Business, 'id' | 'subscriptionName' | 'storageUsedMb' | 'status'> & {
    subscriptionStatus: string | null
  }) {
    return this.request<Business>('/businesses', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  }

  async updateBusiness(businessId: number, payload: Omit<Business, 'id' | 'subscriptionName' | 'storageUsedMb' | 'status'> & {
    subscriptionStatus: string | null
  }) {
    return this.request<Business>(`/businesses/${businessId}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    })
  }

  async deleteBusiness(businessId: number) {
    return this.request<void>(`/businesses/${businessId}`, { method: 'DELETE' })
  }

  async getSubscriptionPlans() {
    return this.request<SubscriptionPlan[]>('/subscription-plans')
  }

  async getUsers() {
    return this.request<ManagedUser[]>('/users')
  }

  async createUser(payload: {
    email: string
    fullName: string
    role: string
    businessId: number | null
    active: boolean
    mustChangePassword: boolean
    accessExpiresAt: string | null
    password: string
  }) {
    return this.request<ManagedUser>('/users', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  }

  async updateUser(userId: number, payload: {
    email: string
    fullName: string
    role: string
    businessId: number | null
    active: boolean
    mustChangePassword: boolean
    accessExpiresAt: string | null
    password?: string
  }) {
    return this.request<ManagedUser>(`/users/${userId}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    })
  }

  async deleteUser(userId: number) {
    return this.request<void>(`/users/${userId}`, { method: 'DELETE' })
  }

  async getAuditLogs() {
    return this.request<AuditLog[]>('/audit-logs')
  }

  async getTaxBreakdown(businessId: number, filter: ReportingFilter) {
    return this.request<TaxBreakdownResponse>(`/tax-breakdown/${businessId}${buildQuery(filter)}`)
  }

  async getTaxFormPreview(filter: ReportingFilter, creditToApply?: number, businessId?: number) {
    const query = new URLSearchParams(buildQuery(filter, businessId).replace(/^\?/, ''))
    if (creditToApply != null && Number.isFinite(creditToApply)) {
      query.set('creditToApply', String(creditToApply))
    }
    const suffix = query.toString() ? `?${query.toString()}` : ''
    return this.request<TaxFormPreview>(`/taxflow/forms/gct-4a/preview${suffix}`)
  }

  async downloadTaxForm(filter: ReportingFilter, creditToApply: number, previewSnapshotHash: string, businessId?: number) {
    return this.request<{ blob: Blob; fileName: string }>(`/taxflow/forms/gct-4a/generate${buildQuery(filter, businessId)}`, {
      method: 'POST',
      body: JSON.stringify({ creditToApply, previewSnapshotHash }),
      expectBlob: true,
    })
  }

  async getBusinessGctProfile(businessId?: number) {
    return this.request<BusinessGctProfile>(`/taxflow/profile${buildQuery(undefined, businessId)}`)
  }

  async updateBusinessGctProfile(payload: {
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
  }, businessId?: number) {
    return this.request<BusinessGctProfile>(`/taxflow/profile${buildQuery(undefined, businessId)}`, {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  }

  async getForm4aDraft(filter: ReportingFilter, businessId?: number) {
    return this.request<Form4aDraft>(`/taxflow/forms/gct-4a/draft${buildQuery(filter, businessId)}`)
  }

  async updateForm4aDraft(filter: ReportingFilter, payload: {
    newAddressFlag?: boolean
    revisedReturnFlag?: boolean
    balanceBroughtForward?: number | null
    adjustmentAmount?: number | null
    adjustmentDescription?: string
    refundChoice?: GctRefundChoice
    gctBeingPaid?: number | null
    gojSubsidyAmount?: number | null
    responsibleOfficerName?: string
    responsibleOfficerTitle?: string
    preparerName?: string
    preparerAddress?: string
    preparerTrn?: string
    preparerContactNumber?: string
    manualOverrides?: Array<{ code: string; value: string }>
  }, businessId?: number) {
    return this.request<Form4aDraft>(`/taxflow/forms/gct-4a/draft${buildQuery(filter, businessId)}`, {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  }

  async validateForm4aDraft(filter: ReportingFilter, businessId?: number) {
    return this.request<Form4aValidation>(`/taxflow/forms/gct-4a/validate${buildQuery(filter, businessId)}`)
  }

  async getForm4aLineSources(filter: ReportingFilter, lineCode: string, businessId?: number) {
    return this.request<Form4aLineSource>(`/taxflow/forms/gct-4a/lines/${encodeURIComponent(lineCode)}${buildQuery(filter, businessId)}`)
  }

  async getForm4aLineRecords(filter: ReportingFilter, lineCode: string, businessId?: number) {
    return this.request<DocumentRecord[]>(`/taxflow/forms/gct-4a/lines/${encodeURIComponent(lineCode)}/records${buildQuery(filter, businessId)}`)
  }

  async updateDocumentTaxMetadata(documentId: number, payload: {
    transactionCategory: GctTransactionCategory
    inputCreditEligibility: GctInputCreditEligibility
    importedGoods: boolean
    importedServices: boolean
    capitalGoods: boolean
    taxWithholdingEntity: boolean
    mixedUse: boolean
    verifiedWithholdingCertificate: boolean
    businessUsePercentage?: number | null
    taxableSalesPortion?: number | null
    evidenceText?: string
    reviewNotes?: string
  }) {
    return this.request<DocumentRecord>(`/taxflow/review-queue/${documentId}/metadata`, {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  }

  async getTaxCreditLedger(businessId?: number) {
    return this.request<TaxCreditLedgerEntry[]>(`/taxflow/credit-ledger${buildQuery(undefined, businessId)}`)
  }

  async getGeneratedForms(businessId?: number) {
    return this.request<GeneratedTaxFormSummary[]>(`/taxflow/forms/gct-4a/history${buildQuery(undefined, businessId)}`)
  }

  async getGeneratedFormAccess(formId: number, businessId?: number) {
    return this.request<DocumentAccessResponse>(`/taxflow/forms/gct-4a/${formId}/access${buildQuery(undefined, businessId)}`)
  }

  async updateGeneratedFormStatus(formId: number, status: GeneratedTaxFormStatus, businessId?: number) {
    return this.request<GeneratedTaxFormSummary>(`/taxflow/forms/gct-4a/${formId}/status${buildQuery(undefined, businessId)}`, {
      method: 'POST',
      body: JSON.stringify({ status }),
    })
  }

  async downloadDetailedReport(filter: ReportingFilter) {
    return this.request<{ blob: Blob; fileName: string }>(`/taxflow/reports/detailed${buildQuery(filter)}`, {
      expectBlob: true,
    })
  }

  async searchAll(query: string, role: SessionUser['role']): Promise<SearchResults> {
    const term = query.trim().toLowerCase()
    if (term.length < 2) {
      return { documents: [], businesses: [], users: [], taxRules: [] }
    }

    const [documents, businesses, users, taxRules] = await Promise.all([
      this.getDocuments().catch(() => [] as DocumentRecord[]),
      (role === 'SUPER_ADMIN' || role === 'ADMIN')
        ? this.getBusinesses().catch(() => [] as Business[])
        : Promise.resolve([] as Business[]),
      (role === 'SUPER_ADMIN' || role === 'ADMIN')
        ? this.getUsers().catch(() => [] as ManagedUser[])
        : Promise.resolve([] as ManagedUser[]),
      (role === 'SUPER_ADMIN' || role === 'ADMIN')
        ? this.getTaxRules().catch(() => [] as TaxRule[])
        : Promise.resolve([] as TaxRule[]),
    ])

    return {
      documents: documents.filter((document) => {
        const haystack = [
          document.fileName,
          document.vendorName,
          document.invoiceNumber,
          document.documentCategory,
          document.classification,
          document.taxCategory,
        ].filter(Boolean).join(' ').toLowerCase()
        return haystack.includes(term)
      }).slice(0, 4),
      businesses: businesses.filter((business) => {
        const haystack = [business.name, business.registrationNumber, business.primaryEmail].join(' ').toLowerCase()
        return haystack.includes(term)
      }).slice(0, 4),
      users: users.filter((user) => {
        const haystack = [user.fullName, user.email, user.businessName, user.role].filter(Boolean).join(' ').toLowerCase()
        return haystack.includes(term)
      }).slice(0, 4),
      taxRules: taxRules.filter((rule) => {
        const haystack = [rule.ruleName, rule.taxCategory].join(' ').toLowerCase()
        return haystack.includes(term)
      }).slice(0, 4),
    }
  }
}

export function saveBlobDownload(blob: Blob, fileName: string) {
  const url = window.URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.URL.revokeObjectURL(url)
}

export function getCurrentReportingFilter(view: 'monthly' | 'quarterly' | 'overall', value?: number, selectedYear?: number): ReportingFilter {
  const now = new Date()
  const year = selectedYear ?? now.getFullYear()
  if (view === 'overall') {
    return { periodType: 'OVERALL' }
  }
  if (view === 'quarterly') {
    return {
      periodType: 'QUARTER',
      year,
      periodValue: value ?? Math.ceil((now.getMonth() + 1) / 3),
    }
  }
  return {
    periodType: 'MONTH',
    year,
    periodValue: value ?? now.getMonth() + 1,
  }
}

export const REPORTING_MONTH_OPTIONS = [
  { label: 'January', value: 1 },
  { label: 'February', value: 2 },
  { label: 'March', value: 3 },
  { label: 'April', value: 4 },
  { label: 'May', value: 5 },
  { label: 'June', value: 6 },
  { label: 'July', value: 7 },
  { label: 'August', value: 8 },
  { label: 'September', value: 9 },
  { label: 'October', value: 10 },
  { label: 'November', value: 11 },
  { label: 'December', value: 12 },
] as const

export function formatCurrency(value: number | null | undefined) {
  const numeric = parseNumber(value)
  return new Intl.NumberFormat('en-JM', {
    style: 'currency',
    currency: 'JMD',
    maximumFractionDigits: 2,
  }).format(numeric ?? 0)
}

export function formatNumber(value: number | null | undefined) {
  const numeric = parseNumber(value)
  return new Intl.NumberFormat('en-JM', {
    maximumFractionDigits: 2,
  }).format(numeric ?? 0)
}

export function formatDate(value: string | null | undefined) {
  if (!value) {
    return 'Not available'
  }
  return new Date(value).toLocaleDateString()
}

export function formatDateTime(value: string | null | undefined) {
  if (!value) {
    return 'Not available'
  }
  return new Date(value).toLocaleString()
}

export function titleCase(value: string | null | undefined) {
  if (!value) {
    return 'Not available'
  }
  return value
    .toLowerCase()
    .split(/[_\s-]+/)
    .filter(Boolean)
    .map((segment) => segment[0].toUpperCase() + segment.slice(1))
    .join(' ')
}

export const api = new ApiClient()
