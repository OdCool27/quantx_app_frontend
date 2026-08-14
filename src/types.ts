export type UserRole = 'SUPER_ADMIN' | 'ADMIN' | 'CLIENT' | 'AUDITOR'

export type ApiMode = 'LIVE' | 'OFFLINE'

export interface PlatformModule {
  name: string
  enabled: boolean
  description: string
}

export interface PlatformOverview {
  productName: string
  backend: string
  frontend: string
  database: string
  storage: string
  authentication: string
  modules: PlatformModule[]
}

export interface SessionUser {
  id: number
  fullName: string
  email: string
  role: UserRole
  businessId: number | null
  businessName: string | null
  mustChangePassword: boolean
  accessExpiresAt: string | null
}

export interface AuthResponse {
  token: string
  expiresAt: string
  user: SessionUser
}

export interface DashboardSummary {
  periodType: 'MONTH' | 'QUARTER' | 'OVERALL'
  year: number
  periodValue: number
  selectedPeriodLabel: string
  comparisonPeriodLabel: string
  currentIncome: number
  currentExpense: number
  incomeDelta: number
  expenseDelta: number
  inputTax: number
  outputTax: number
  netTax: number
  recordsPendingReview: number
  humanReviewedRecords: number
  exemptedRecords: number
  totalDocuments: number
  activeBusinesses: number
  activeTaxRules: number
  analysisSummary: string
  trendDirection: string
  analysisUpdatedAt: string
}

export interface DocumentRecord {
  id: number
  fileName: string
  sourceFileName: string | null
  documentType: string
  classification: string | null
  amount: number | null
  declaredTaxAmount: number | null
  aiTaxAmount: number | null
  detectedTaxAmount: number | null
  reviewedTaxAmount: number | null
  customReviewedTaxAmount: number | null
  taxCategory: string | null
  detectedTaxCategory: string | null
  reviewStatus: string | null
  reviewReason: string | null
  humanReviewedBy: string | null
  humanReviewedAt: string | null
  aiGctApplicable: boolean
  certificateApplied: boolean
  aiSummary: string | null
  currencyCode: string | null
  vendorName: string | null
  invoiceNumber: string | null
  invoiceDate: string | null
  documentCategory: string | null
  tags: string[]
  aiConfidenceScore: number | null
  discrepancyAmount: number | null
  taxPercentage: number | null
  detectedTaxPercentage: number | null
  reviewedTaxPercentage: number | null
  uploadedAt: string
}

export interface DocumentUploadResponse {
  uploadMode: 'SOURCE_DOCUMENT' | 'FINANCIAL_DATASET'
  message: string
  documents: DocumentRecord[]
  importSummary: null | {
    totalRecords: number
    incomeRecords: number
    expenseRecords: number
    successfullyImported: number
    failedImports: number
    columnMappings: string[]
  }
}

export interface DocumentUploadSummary {
  representativeDocumentId: number
  sourceFileName: string
  uploadType: 'FINANCIAL_DATASET' | 'SOURCE_DOCUMENT'
  recordCount: number
  totalAmount: number
  uploadedAt: string
}

export interface ReviewItem {
  id: number
  fileName: string
  amount: number | null
  declaredTaxAmount: number | null
  aiTaxAmount: number | null
  taxCategory: string | null
  taxPercentage: number | null
  reviewReason: string | null
  aiSummary: string | null
  invoiceNumber: string | null
  uploadedAt: string
}

export interface DocumentAccessResponse {
  previewUrl: string
  downloadUrl: string
}

export interface TaxRule {
  id: number
  ruleName: string
  taxCategory: string
  taxPercentage: number
  effectiveDate: string
  expirationDate: string | null
  activeStatus: boolean
}

export interface CertificateSummary {
  id: number
  fileName: string
  invoiceNumber: string | null
  certificateReference: string | null
  aiSummary: string | null
  matchedRecords: number
  uploadedAt: string
}

export interface Business {
  id: number
  name: string
  registrationNumber: string
  primaryEmail: string
  primaryPhoneNumber: string
  address: string
  subscriptionPlanId: number
  subscriptionName: string
  subscriptionStartDate: string | null
  subscriptionRenewalDate: string | null
  subscriptionStatus: string | null
  billingReference: string | null
  storageAllocationMb: number | null
  storageUsedMb: number | null
  status: string
}

export interface SubscriptionPlan {
  id: number
  name: string
  monthlyPriceJmd: number
  minimumUsers: number
  storageAllocationGb: number
  cloudStackEnabled: boolean
  taxFlowEnabled: boolean
  featureFlags: string
}

export interface ManagedUser {
  id: number
  email: string
  fullName: string
  role: UserRole
  businessId: number | null
  businessName: string | null
  active: boolean
  mustChangePassword: boolean
  accessExpiresAt: string | null
}

export interface AuditLog {
  id: number
  actorEmail: string
  actorRole: UserRole
  businessId: number | null
  businessName: string | null
  action: string
  targetType: string
  targetId: string | null
  details: string
  createdDate: string
}

export interface TaxCategoryAmount {
  category: string
  amount: number
}

export interface TaxSummaryBlock {
  totalTax: number
  totalAmount: number
  recordCount: number
  activeCategories: number
}

export interface TaxBreakdownResponse {
  businessId: number
  taxBreakdown: {
    income: {
      monthly: TaxCategoryAmount[]
      quarterly: TaxCategoryAmount[]
      overall: TaxCategoryAmount[]
    }
    expenditure: {
      monthly: TaxCategoryAmount[]
      quarterly: TaxCategoryAmount[]
      overall: TaxCategoryAmount[]
    }
  }
  taxSummary: {
    income: {
      monthly: TaxSummaryBlock
      quarterly: TaxSummaryBlock
      overall: TaxSummaryBlock
    }
    expenditure: {
      monthly: TaxSummaryBlock
      quarterly: TaxSummaryBlock
      overall: TaxSummaryBlock
    }
  }
  generatedAt: string
}

export interface TaxFormField {
  key: string
  label: string
  value: string
  manualCompletionRequired: boolean
}

export type GctValueProvenance =
  | 'BUSINESS_PROFILE'
  | 'DOCUMENT_EXTRACTION'
  | 'DATASET_IMPORT'
  | 'VERIFIED_CERTIFICATE'
  | 'CALCULATED'
  | 'MANUAL_ENTRY'
  | 'MANUAL_OVERRIDE'
  | 'PRIOR_RETURN'

export type GctSpecialFormType = 'STANDARD' | 'TOURISM' | 'INSURANCE' | 'POWER_SUPPLY'

export type GctRefundChoice = 'NONE' | 'REFUND' | 'CREDIT'

export type GctForm4aDraftStatus = 'DRAFT' | 'NEEDS_REVIEW' | 'READY' | 'GENERATED'

export type GctTransactionCategory =
  | 'STANDARD_RATED_SUPPLY'
  | 'OTHER_RATE_SUPPLY'
  | 'EXEMPT_SUPPLY'
  | 'ZERO_RATED_SUPPLY'
  | 'EXPORT_SUPPLY'
  | 'IMPORTED_SERVICE_SUPPLY'
  | 'LOCAL_PURCHASE'
  | 'LOCAL_EXPENSE'
  | 'IMPORTED_GOODS'
  | 'IMPORTED_SERVICE_PURCHASE'
  | 'CAPITAL_GOODS'
  | 'GCT_WITHHELD_BY_TWE'
  | 'OUTPUT_TAX_ADJUSTMENT'
  | 'INPUT_TAX_ADJUSTMENT'
  | 'PERSONAL_NON_BUSINESS_USE'
  | 'MIXED_USE'
  | 'DEFERRED_GCT'
  | 'OTHER'

export type GctInputCreditEligibility = 'ELIGIBLE' | 'INELIGIBLE' | 'PARTIAL' | 'NEEDS_REVIEW'

export interface TaxFormIssue {
  severity: 'ERROR' | 'WARNING' | string
  blocking: boolean
  code: string
  section: string
  documentId: number | null
  message: string
  recommendedAction: string
}

export interface TaxFormReconciliationCheck {
  code: string
  label: string
  status: 'PASSED' | 'WARNING' | 'FAILED' | string
  details: string
}

export type GeneratedTaxFormStatus =
  | 'DRAFT'
  | 'READY_FOR_REVIEW'
  | 'APPROVED'
  | 'GENERATED'
  | 'FILED'
  | 'SUPERSEDED'
  | 'VOIDED'
  | 'GENERATION_FAILED'

export interface TaxFormPreview {
  periodType: 'MONTH' | 'QUARTER' | 'OVERALL'
  year: number
  periodValue: number
  periodLabel: string
  periodStartDate: string
  periodEndDate: string
  totalIncome: number
  totalExpense: number
  outputTax: number
  inputTax: number
  netTaxPosition: number
  liabilityBeforeCredit: number
  availableCreditBalance: number
  maximumCreditUsable: number
  requestedCreditAmount: number
  appliedCreditAmount: number
  generatedCreditAmount: number
  finalTaxPayable: number
  endingCreditBalance: number
  readyForGeneration: boolean
  lifecycleStatus: GeneratedTaxFormStatus
  calculationVersion: string
  templateVersion: string
  templateChecksum: string
  mappingVersion: string
  sourceSnapshotHash: string
  templateName: string
  mappedFields: TaxFormField[]
  manualCompletionItems: string[]
  blockingIssues: TaxFormIssue[]
  warnings: TaxFormIssue[]
  reconciliationChecks: TaxFormReconciliationCheck[]
}

export interface BusinessGctProfile {
  businessId: number
  registeredBusinessName: string | null
  trn: string | null
  registeredAddress: string | null
  businessActivity: string | null
  responsibleOfficerName: string | null
  responsibleOfficerTitle: string | null
  preparerName: string | null
  preparerAddress: string | null
  preparerTrn: string | null
  preparerContactNumber: string | null
  specialFormType: GctSpecialFormType
  fallbackToBusinessRecord: boolean
  businessName?: string | null
  businessTrn?: string | null
  businessAddress?: string | null
  registeredBusinessNameSource?: string
  trnSource?: string
  registeredAddressSource?: string
  identityConflicts?: string[]
}

export interface Form4aLineValue {
  lineCode: string
  label: string
  section: string
  renderedValue: string
  numericValue: number | null
  provenance: GctValueProvenance
  editable: boolean
  requiresReview: boolean
  contributingDocumentIds: number[]
}

export interface Form4aDraftManualOverride {
  code: string
  value: string
}

export interface Form4aDraft {
  draftId: number | null
  businessId: number
  periodType: 'MONTH' | 'QUARTER' | 'OVERALL'
  year: number
  periodValue: number
  periodStartDate: string
  periodEndDate: string
  status: GctForm4aDraftStatus
  templateRevision: string
  stale: boolean
  sourceSnapshotHash: string
  newAddressFlag: boolean
  revisedReturnFlag: boolean
  balanceBroughtForward: number | null
  adjustmentAmount: number | null
  adjustmentDescription: string | null
  refundChoice: GctRefundChoice
  gctBeingPaid: number | null
  gojSubsidyAmount: number | null
  responsibleOfficerName: string | null
  responsibleOfficerTitle: string | null
  preparerName: string | null
  preparerAddress: string | null
  preparerTrn: string | null
  preparerContactNumber: string | null
  lines: Form4aLineValue[]
  blockingIssues: TaxFormIssue[]
  warnings: TaxFormIssue[]
  manualOverrides: Record<string, string>
  sourceCalculationVersion: string
}

export interface Form4aValidation {
  ready: boolean
  stale: boolean
  blockingIssues: TaxFormIssue[]
  warnings: TaxFormIssue[]
}

export interface Form4aLineSource {
  lineCode: string
  label: string
  recordCount: number
  documentIds: number[]
}

export interface TaxCreditLedgerEntry {
  id: number
  periodType: 'MONTH' | 'QUARTER' | 'OVERALL'
  year: number
  periodValue: number
  periodLabel: string
  entryType: string
  startingCreditBalance: number
  generatedCreditAmount: number
  appliedCreditAmount: number
  endingCreditBalance: number
  recordedBy: string | null
  referenceLabel: string | null
  status: string | null
  generatedFormId: number | null
  reversalReferenceId: number | null
  reason: string | null
  recordedAt: string
}

export interface GeneratedTaxFormSummary {
  id: number
  periodType: 'MONTH' | 'QUARTER' | 'OVERALL'
  year: number
  periodValue: number
  periodLabel: string
  formType: string
  status: GeneratedTaxFormStatus
  versionNumber: number
  calculationVersion: string
  sourceSnapshotHash: string
  templateVersion: string
  pdfChecksum: string
  availableCreditBalance: number
  maximumCreditUsable: number
  requestedCreditAmount: number
  appliedCreditAmount: number
  generatedCreditAmount: number
  finalTaxPayable: number
  createdBy: string | null
  approvedBy: string | null
  createdAt: string
  finalizedAt: string | null
  filedAt: string | null
  supersededFormId: number | null
  failureReason: string | null
}

export interface TaxComparisonBucket {
  bucketKey: string
  bucketLabel: string
  bucketStartDate: string
  bucketEndDate: string
  outputGct: number
  inputGct: number
  netGctBeforeCredit: number
}

export interface TaxComparisonSummary {
  outputGct: number
  inputGct: number
  netGctBeforeCredit: number
  creditApplied: number
  finalGctPayable: number
  creditCarriedForward: number
}

export interface TaxComparisonResponse {
  businessId: number
  reportingYear: number
  periodType: 'MONTH' | 'QUARTER' | 'OVERALL'
  periodValue: number
  selectedPeriodLabel: string
  currency: string
  calculationVersion: string
  calculationTimestamp: string
  summary: TaxComparisonSummary
  buckets: TaxComparisonBucket[]
}

export interface SearchResults {
  documents: DocumentRecord[]
  businesses: Business[]
  users: ManagedUser[]
  taxRules: TaxRule[]
}

export interface NotificationItem {
  id: string
  title: string
  message: string
  type: 'INFO' | 'WARNING' | 'SUCCESS' | 'ERROR'
  read: boolean
  createdAt: string
}

export interface WorkspaceTask {
  id: string
  title: string
  dueDate: string
  priority: 'HIGH' | 'MEDIUM' | 'LOW'
  status: 'PENDING' | 'COMPLETED'
  module: string
}
