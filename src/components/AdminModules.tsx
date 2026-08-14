import { useEffect, useMemo, useState } from 'react'
import {
  Building2,
  Edit2,
  History,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Users2,
  X,
} from 'lucide-react'
import { api, formatCurrency, formatDate, formatDateTime, titleCase } from '../api'
import type { AuditLog, Business, ManagedUser, SessionUser, SubscriptionPlan, UserRole } from '../types'

type AdminModulesProps = {
  user: SessionUser
  activeAdminSection: 'Businesses' | 'Users' | 'Audit'
  onSectionChange: (section: 'Businesses' | 'Users' | 'Audit') => void
  highlightItemId?: string
  onBusinessMutation?: (businessId: number) => void
}

type BusinessFormState = {
  id: number | null
  name: string
  registrationNumber: string
  primaryEmail: string
  primaryPhoneNumber: string
  address: string
  subscriptionPlanId: number
  storageAllocationMb: number
  subscriptionStartDate: string
  subscriptionRenewalDate: string
  subscriptionStatus: string
  billingReference: string
}

type UserFormState = {
  id: number | null
  fullName: string
  email: string
  role: UserRole
  businessId: string
  active: boolean
  mustChangePassword: boolean
  accessExpiresAt: string
  password: string
}

const emptyBusinessForm: BusinessFormState = {
  id: null,
  name: '',
  registrationNumber: '',
  primaryEmail: '',
  primaryPhoneNumber: '',
  address: '',
  subscriptionPlanId: 0,
  storageAllocationMb: 3072,
  subscriptionStartDate: '',
  subscriptionRenewalDate: '',
  subscriptionStatus: 'ASSIGNED',
  billingReference: '',
}

const emptyUserForm: UserFormState = {
  id: null,
  fullName: '',
  email: '',
  role: 'CLIENT',
  businessId: '',
  active: true,
  mustChangePassword: true,
  accessExpiresAt: '',
  password: '',
}

function roleRequiresBusiness(role: UserRole) {
  return role !== 'SUPER_ADMIN'
}

function toDateTimeLocal(value: string | null) {
  if (!value) {
    return ''
  }
  const date = new Date(value)
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000)
  return local.toISOString().slice(0, 16)
}

export default function AdminModules({
  user,
  activeAdminSection,
  onSectionChange,
  highlightItemId,
  onBusinessMutation,
}: AdminModulesProps) {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [businesses, setBusinesses] = useState<Business[]>([])
  const [subscriptionPlans, setSubscriptionPlans] = useState<SubscriptionPlan[]>([])
  const [users, setUsers] = useState<ManagedUser[]>([])
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([])
  const [showBusinessModal, setShowBusinessModal] = useState(false)
  const [showUserModal, setShowUserModal] = useState(false)
  const [businessForm, setBusinessForm] = useState<BusinessFormState>(emptyBusinessForm)
  const [userForm, setUserForm] = useState<UserFormState>(emptyUserForm)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    void loadSection()
  }, [activeAdminSection])

  useEffect(() => {
    if (!highlightItemId) {
      return
    }
    if (activeAdminSection === 'Businesses') {
      const business = businesses.find((item) => String(item.id) === highlightItemId)
      if (business) {
        openBusinessEditor(business)
      }
    }
    if (activeAdminSection === 'Users') {
      const managedUser = users.find((item) => String(item.id) === highlightItemId)
      if (managedUser) {
        openUserEditor(managedUser)
      }
    }
  }, [activeAdminSection, businesses, highlightItemId, users])

  async function loadSection() {
    setLoading(true)
    setError('')
    try {
      if (activeAdminSection === 'Businesses') {
        const [nextBusinesses, nextPlans] = await Promise.all([api.getBusinesses(), api.getSubscriptionPlans()])
        setBusinesses(nextBusinesses)
        setSubscriptionPlans(nextPlans)
        if (!businessForm.subscriptionPlanId && nextPlans.length > 0) {
          setBusinessForm((current) => ({ ...current, subscriptionPlanId: nextPlans[0].id }))
        }
      }
      if (activeAdminSection === 'Users') {
        const [nextUsers, nextBusinesses] = await Promise.all([api.getUsers(), api.getBusinesses()])
        setUsers(nextUsers)
        setBusinesses(nextBusinesses)
      }
      if (activeAdminSection === 'Audit' && user.role === 'SUPER_ADMIN') {
        setAuditLogs(await api.getAuditLogs())
      }
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to load admin section.')
    } finally {
      setLoading(false)
    }
  }

  function openBusinessEditor(business?: Business) {
    if (!business) {
      setBusinessForm({
        ...emptyBusinessForm,
        subscriptionPlanId: subscriptionPlans[0]?.id || 0,
      })
      setShowBusinessModal(true)
      return
    }
    setBusinessForm({
      id: business.id,
      name: business.name,
      registrationNumber: business.registrationNumber,
      primaryEmail: business.primaryEmail,
      primaryPhoneNumber: business.primaryPhoneNumber,
      address: business.address,
      subscriptionPlanId: business.subscriptionPlanId,
      storageAllocationMb: business.storageAllocationMb || 3072,
      subscriptionStartDate: business.subscriptionStartDate || '',
      subscriptionRenewalDate: business.subscriptionRenewalDate || '',
      subscriptionStatus: business.subscriptionStatus || 'ASSIGNED',
      billingReference: business.billingReference || '',
    })
    setShowBusinessModal(true)
  }

  function openUserEditor(managedUser?: ManagedUser) {
    if (!managedUser) {
      setUserForm({
        ...emptyUserForm,
        businessId: user.role === 'ADMIN' && user.businessId ? String(user.businessId) : '',
      })
      setShowUserModal(true)
      return
    }
    setUserForm({
      id: managedUser.id,
      fullName: managedUser.fullName,
      email: managedUser.email,
      role: managedUser.role,
      businessId: managedUser.businessId ? String(managedUser.businessId) : '',
      active: managedUser.active,
      mustChangePassword: managedUser.mustChangePassword,
      accessExpiresAt: toDateTimeLocal(managedUser.accessExpiresAt),
      password: '',
    })
    setShowUserModal(true)
  }

  async function handleBusinessSubmit(event: React.FormEvent) {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      const payload = {
        name: businessForm.name,
        registrationNumber: businessForm.registrationNumber,
        primaryEmail: businessForm.primaryEmail,
        primaryPhoneNumber: businessForm.primaryPhoneNumber,
        address: businessForm.address,
        subscriptionPlanId: Number(businessForm.subscriptionPlanId),
        storageAllocationMb: Number(businessForm.storageAllocationMb),
        subscriptionStartDate: businessForm.subscriptionStartDate || null,
        subscriptionRenewalDate: businessForm.subscriptionRenewalDate || null,
        subscriptionStatus: businessForm.subscriptionStatus,
        billingReference: businessForm.billingReference || null,
      }
      if (businessForm.id) {
        await api.updateBusiness(businessForm.id, payload)
        onBusinessMutation?.(businessForm.id)
      } else {
        const created = await api.createBusiness(payload)
        onBusinessMutation?.(created.id)
      }
      setShowBusinessModal(false)
      await loadSection()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to save business.')
    } finally {
      setSaving(false)
    }
  }

  async function handleUserSubmit(event: React.FormEvent) {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      const payload = {
        email: userForm.email,
        fullName: userForm.fullName,
        role: userForm.role,
        businessId: userForm.businessId ? Number(userForm.businessId) : null,
        active: userForm.active,
        mustChangePassword: userForm.mustChangePassword,
        accessExpiresAt: userForm.accessExpiresAt || null,
        password: userForm.password,
      }
      if (userForm.id) {
        await api.updateUser(userForm.id, payload)
      } else {
        await api.createUser({
          ...payload,
          password: userForm.password || 'ChangeMe@2027',
        })
      }
      setShowUserModal(false)
      await loadSection()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to save user.')
    } finally {
      setSaving(false)
    }
  }

  async function handleBusinessDelete(business: Business) {
    const confirmed = window.confirm(
      `Delete ${business.name} (${business.registrationNumber})? This permanently deletes its users, uploaded documents, certificates, drafts, tax history, and generated forms.`,
    )
    if (!confirmed) {
      return
    }
    setSaving(true)
    setError('')
    try {
      await api.deleteBusiness(business.id)
      onBusinessMutation?.(business.id)
      await loadSection()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to delete business.')
    } finally {
      setSaving(false)
    }
  }

  async function handleUserDelete(managedUser: ManagedUser) {
    const confirmed = window.confirm(
      `Delete ${managedUser.fullName} (${managedUser.email})? The account will be removed, while documents and certificates uploaded by the user will be preserved.`,
    )
    if (!confirmed) {
      return
    }
    setSaving(true)
    setError('')
    try {
      await api.deleteUser(managedUser.id)
      await loadSection()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to delete user.')
    } finally {
      setSaving(false)
    }
  }

  const visibleBusinesses = useMemo(() => businesses.filter((business) => (
    [business.name, business.registrationNumber, business.primaryEmail].join(' ').toLowerCase().includes(searchQuery.toLowerCase())
  )), [businesses, searchQuery])

  const visibleUsers = useMemo(() => users.filter((managedUser) => (
    [managedUser.fullName, managedUser.email, managedUser.businessName, managedUser.role].filter(Boolean).join(' ').toLowerCase().includes(searchQuery.toLowerCase())
  )), [searchQuery, users])

  const visibleAuditLogs = useMemo(() => auditLogs.filter((log) => (
    [log.actorEmail, log.action, log.details, log.targetType, log.targetId].filter(Boolean).join(' ').toLowerCase().includes(searchQuery.toLowerCase())
  )), [auditLogs, searchQuery])

  if (user.role !== 'SUPER_ADMIN' && user.role !== 'ADMIN') {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-rose-200 bg-rose-50 p-8 py-16 text-center">
        <Lock className="mx-auto h-8 w-8 text-rose-600" />
        <h3 className="mt-4 text-sm font-bold uppercase tracking-wide text-rose-950">Access Denied</h3>
        <p className="mt-2 text-xs font-semibold leading-relaxed text-rose-600">
          Your current role cannot access tenant and platform administration.
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex border-b border-slate-200">
        <button type="button" onClick={() => onSectionChange('Businesses')} className={`flex items-center gap-2 border-b-2 px-5 py-3.5 text-xs font-semibold tracking-wide transition ${activeAdminSection === 'Businesses' ? 'border-blue-500 text-blue-700' : 'border-transparent text-slate-400 hover:border-slate-300 hover:text-slate-800'}`}>
          <Building2 className="h-4 w-4" />
          <span>Businesses</span>
        </button>
        <button type="button" onClick={() => onSectionChange('Users')} className={`flex items-center gap-2 border-b-2 px-5 py-3.5 text-xs font-semibold tracking-wide transition ${activeAdminSection === 'Users' ? 'border-blue-500 text-blue-700' : 'border-transparent text-slate-400 hover:border-slate-300 hover:text-slate-800'}`}>
          <Users2 className="h-4 w-4" />
          <span>Users</span>
        </button>
        <button type="button" onClick={() => onSectionChange('Audit')} className={`flex items-center gap-2 border-b-2 px-5 py-3.5 text-xs font-semibold tracking-wide transition ${activeAdminSection === 'Audit' ? 'border-blue-500 text-blue-700' : 'border-transparent text-slate-400 hover:border-slate-300 hover:text-slate-800'}`}>
          <History className="h-4 w-4" />
          <span>Audit</span>
        </button>
      </div>

      {error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-700">{error}</div>
      ) : null}

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-80">
          <input
            type="text"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder={`Search ${activeAdminSection.toLowerCase()}...`}
            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs outline-hidden focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-100"
          />
          <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
        </div>
        {activeAdminSection === 'Businesses' && user.role === 'SUPER_ADMIN' ? (
          <button type="button" onClick={() => openBusinessEditor()} className="flex items-center gap-1 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-blue-700">
            <Plus className="h-4 w-4" />
            <span>Add Business</span>
          </button>
        ) : null}
        {activeAdminSection === 'Users' ? (
          <button type="button" onClick={() => openUserEditor()} className="flex items-center gap-1 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-blue-700">
            <Plus className="h-4 w-4" />
            <span>Create User</span>
          </button>
        ) : null}
      </div>

      {loading ? (
        <div className="flex flex-col items-center justify-center gap-2 py-24">
          <RefreshCw className="h-6 w-6 animate-spin text-blue-500" />
          <span className="font-mono text-xs text-slate-400">Loading administrative data...</span>
        </div>
      ) : null}

      {!loading && activeAdminSection === 'Businesses' ? (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/50 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                <th className="px-4 py-3">Business</th>
                <th className="px-4 py-3">Registration</th>
                <th className="px-4 py-3">Subscription</th>
                <th className="px-4 py-3">Storage</th>
                <th className="px-4 py-3">Renewal</th>
                <th className="px-4 py-3 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibleBusinesses.map((business) => (
                <tr key={business.id} className="hover:bg-slate-50/50">
                  <td className="px-4 py-3">
                    <p className="font-bold text-slate-800">{business.name}</p>
                    <p className="text-[10px] text-slate-500">{business.primaryEmail}</p>
                  </td>
                  <td className="px-4 py-3 font-mono text-slate-500">{business.registrationNumber}</td>
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-700">{business.subscriptionName}</p>
                    <p className="text-[10px] text-slate-400">{titleCase(business.subscriptionStatus)}</p>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{formatNumberMb(business.storageUsedMb)} / {formatNumberMb(business.storageAllocationMb)}</td>
                  <td className="px-4 py-3 text-slate-500">{formatDate(business.subscriptionRenewalDate)}</td>
                  <td className="px-4 py-3 text-center">
                    <div className="flex justify-center gap-1">
                      <button type="button" onClick={() => openBusinessEditor(business)} className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-800" title="Edit business">
                        <Edit2 className="h-4 w-4" />
                      </button>
                      {user.role === 'SUPER_ADMIN' ? (
                        <button type="button" onClick={() => void handleBusinessDelete(business)} disabled={saving} className="rounded p-1 text-rose-400 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-50" title="Delete business">
                          <Trash2 className="h-4 w-4" />
                        </button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {!loading && activeAdminSection === 'Users' ? (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/50 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Business</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Access Expires</th>
                <th className="px-4 py-3 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibleUsers.map((managedUser) => (
                <tr key={managedUser.id} className="hover:bg-slate-50/50">
                  <td className="px-4 py-3">
                    <p className="font-bold text-slate-800">{managedUser.fullName}</p>
                    <p className="text-[10px] text-slate-500">{managedUser.email}</p>
                  </td>
                  <td className="px-4 py-3">{titleCase(managedUser.role)}</td>
                  <td className="px-4 py-3 text-slate-600">{managedUser.businessName || 'Global access'}</td>
                  <td className="px-4 py-3">{managedUser.active ? 'Active' : 'Inactive'}</td>
                  <td className="px-4 py-3 text-slate-500">{formatDateTime(managedUser.accessExpiresAt)}</td>
                  <td className="px-4 py-3 text-center">
                    <div className="flex justify-center gap-1">
                      <button type="button" onClick={() => openUserEditor(managedUser)} className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-800" title="Edit user">
                        <Edit2 className="h-4 w-4" />
                      </button>
                      <button type="button" onClick={() => void handleUserDelete(managedUser)} disabled={saving} className="rounded p-1 text-rose-400 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-50" title="Delete user">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {!loading && activeAdminSection === 'Audit' ? (
        user.role === 'SUPER_ADMIN' ? (
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/50 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Actor</th>
                  <th className="px-4 py-3">Business</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Target</th>
                  <th className="px-4 py-3">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleAuditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/50">
                    <td className="px-4 py-3 font-mono text-slate-400">{formatDateTime(log.createdDate)}</td>
                    <td className="px-4 py-3">
                      <p className="font-bold text-slate-800">{log.actorEmail}</p>
                      <p className="text-[10px] text-slate-500">{titleCase(log.actorRole)}</p>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{log.businessName || 'Platform'}</td>
                    <td className="px-4 py-3 text-slate-700">{titleCase(log.action)}</td>
                    <td className="px-4 py-3 text-slate-500">{titleCase(log.targetType)} {log.targetId ? `(${log.targetId})` : ''}</td>
                    <td className="px-4 py-3 text-slate-600">{log.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-8 text-center text-xs text-rose-700">
            Global audit logs are limited to SUPER_ADMIN users.
          </div>
        )
      ) : null}

      {showBusinessModal ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs">
          <div className="w-[42rem] rounded-xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">{businessForm.id ? 'Update Business' : 'Create Business'}</h3>
              <button type="button" onClick={() => setShowBusinessModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleBusinessSubmit} className="space-y-4 text-xs font-semibold">
              <div className="grid grid-cols-2 gap-3">
                <input value={businessForm.name} onChange={(event) => setBusinessForm((current) => ({ ...current, name: event.target.value }))} placeholder="Business name" className="w-full rounded border border-slate-200 p-2" />
                <input value={businessForm.registrationNumber} onChange={(event) => setBusinessForm((current) => ({ ...current, registrationNumber: event.target.value }))} placeholder="Registration number" className="w-full rounded border border-slate-200 p-2" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input type="email" value={businessForm.primaryEmail} onChange={(event) => setBusinessForm((current) => ({ ...current, primaryEmail: event.target.value }))} placeholder="Primary email" className="w-full rounded border border-slate-200 p-2" />
                <input value={businessForm.primaryPhoneNumber} onChange={(event) => setBusinessForm((current) => ({ ...current, primaryPhoneNumber: event.target.value }))} placeholder="Phone number" className="w-full rounded border border-slate-200 p-2" />
              </div>
              <textarea value={businessForm.address} onChange={(event) => setBusinessForm((current) => ({ ...current, address: event.target.value }))} placeholder="Address" rows={3} className="w-full rounded border border-slate-200 p-2" />
              <div className="grid grid-cols-2 gap-3">
                <select value={businessForm.subscriptionPlanId} onChange={(event) => setBusinessForm((current) => ({ ...current, subscriptionPlanId: Number(event.target.value) }))} className="w-full rounded border border-slate-200 p-2">
                  {subscriptionPlans.map((plan) => (
                    <option key={plan.id} value={plan.id}>{plan.name} • {formatCurrency(plan.monthlyPriceJmd)}</option>
                  ))}
                </select>
                <input type="number" min="512" step="256" value={businessForm.storageAllocationMb} onChange={(event) => setBusinessForm((current) => ({ ...current, storageAllocationMb: Number(event.target.value) }))} placeholder="Storage allocation MB" className="w-full rounded border border-slate-200 p-2" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input type="date" value={businessForm.subscriptionStartDate} onChange={(event) => setBusinessForm((current) => ({ ...current, subscriptionStartDate: event.target.value }))} className="w-full rounded border border-slate-200 p-2" />
                <input type="date" value={businessForm.subscriptionRenewalDate} onChange={(event) => setBusinessForm((current) => ({ ...current, subscriptionRenewalDate: event.target.value }))} className="w-full rounded border border-slate-200 p-2" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <select value={businessForm.subscriptionStatus} onChange={(event) => setBusinessForm((current) => ({ ...current, subscriptionStatus: event.target.value }))} className="w-full rounded border border-slate-200 p-2">
                  {['ASSIGNED', 'ACTIVE', 'PAST_DUE', 'CANCELED'].map((option) => <option key={option} value={option}>{titleCase(option)}</option>)}
                </select>
                <input value={businessForm.billingReference} onChange={(event) => setBusinessForm((current) => ({ ...current, billingReference: event.target.value }))} placeholder="Billing reference" className="w-full rounded border border-slate-200 p-2" />
              </div>
              <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
                <button type="button" onClick={() => setShowBusinessModal(false)} className="rounded border border-slate-200 px-4 py-2 text-slate-600 hover:bg-slate-50">Cancel</button>
                <button type="submit" disabled={saving} className="rounded bg-blue-600 px-5 py-2 text-white hover:bg-blue-700 disabled:opacity-60">{saving ? 'Saving...' : businessForm.id ? 'Update Business' : 'Create Business'}</button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {showUserModal ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs">
          <div className="w-[42rem] rounded-xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">{userForm.id ? 'Update User' : 'Create User'}</h3>
              <button type="button" onClick={() => setShowUserModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleUserSubmit} className="space-y-4 text-xs font-semibold">
              <div className="grid grid-cols-2 gap-3">
                <input value={userForm.fullName} onChange={(event) => setUserForm((current) => ({ ...current, fullName: event.target.value }))} placeholder="Full name" className="w-full rounded border border-slate-200 p-2" />
                <input type="email" value={userForm.email} onChange={(event) => setUserForm((current) => ({ ...current, email: event.target.value }))} placeholder="Email" className="w-full rounded border border-slate-200 p-2" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={userForm.role}
                  onChange={(event) => setUserForm((current) => {
                    const nextRole = event.target.value as UserRole
                    return {
                      ...current,
                      role: nextRole,
                      businessId: roleRequiresBusiness(nextRole)
                        ? (user.role === 'ADMIN' && user.businessId ? String(user.businessId) : current.businessId)
                        : '',
                    }
                  })}
                  className="w-full rounded border border-slate-200 p-2"
                >
                  {user.role === 'SUPER_ADMIN' ? <option value="SUPER_ADMIN">Super Admin</option> : null}
                  {user.role === 'SUPER_ADMIN' ? <option value="ADMIN">Business Admin</option> : null}
                  <option value="CLIENT">Client</option>
                  <option value="AUDITOR">Auditor</option>
                </select>
                <select value={userForm.businessId} disabled={user.role === 'ADMIN' || !roleRequiresBusiness(userForm.role)} onChange={(event) => setUserForm((current) => ({ ...current, businessId: event.target.value }))} className="w-full rounded border border-slate-200 p-2">
                  <option value="">{roleRequiresBusiness(userForm.role) ? 'Select business' : 'Platform access (no business)'}</option>
                  {businesses.map((business) => <option key={business.id} value={business.id}>{business.name}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input type="password" value={userForm.password} onChange={(event) => setUserForm((current) => ({ ...current, password: event.target.value }))} placeholder={userForm.id ? 'Leave blank to keep password' : 'Initial password'} className="w-full rounded border border-slate-200 p-2" />
                <input type="datetime-local" value={userForm.accessExpiresAt} onChange={(event) => setUserForm((current) => ({ ...current, accessExpiresAt: event.target.value }))} className="w-full rounded border border-slate-200 p-2" />
              </div>
              <div className="flex items-center gap-4 text-xs">
                <label className="flex items-center gap-2"><input type="checkbox" checked={userForm.active} onChange={(event) => setUserForm((current) => ({ ...current, active: event.target.checked }))} />Active account</label>
                <label className="flex items-center gap-2"><input type="checkbox" checked={userForm.mustChangePassword} onChange={(event) => setUserForm((current) => ({ ...current, mustChangePassword: event.target.checked }))} />Force password reset</label>
              </div>
              <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
                <button type="button" onClick={() => setShowUserModal(false)} className="rounded border border-slate-200 px-4 py-2 text-slate-600 hover:bg-slate-50">Cancel</button>
                <button type="submit" disabled={saving} className="rounded bg-blue-600 px-5 py-2 text-white hover:bg-blue-700 disabled:opacity-60">{saving ? 'Saving...' : userForm.id ? 'Update User' : 'Create User'}</button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  )
}

function formatNumberMb(value: number | null) {
  return value == null ? '0 MB' : `${Math.round(value)} MB`
}
