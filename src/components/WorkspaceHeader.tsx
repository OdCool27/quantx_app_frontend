import { useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  Bell,
  Briefcase,
  CheckSquare,
  ChevronDown,
  Database,
  FileText,
  Globe,
  RefreshCw,
  Search,
  Terminal,
  User as UserIcon,
  X,
} from 'lucide-react'
import { api, formatDateTime, getCurrentReportingFilter, titleCase } from '../api'
import type {
  ApiMode,
  Business,
  NotificationItem,
  SearchResults,
  SessionUser,
  WorkspaceTask,
} from '../types'

type WorkspaceHeaderProps = {
  onSearchSelect: (module: string, itemId?: string) => void
  activeBusiness: Business | null
  onBusinessChange: (business: Business | null) => void
  user: SessionUser
}

function getCurrentFilingDeadline() {
  const now = new Date()
  return new Date(now.getFullYear(), now.getMonth() + 2, 0).toISOString().slice(0, 10)
}

export default function WorkspaceHeader({
  onSearchSelect,
  activeBusiness,
  onBusinessChange,
  user,
}: WorkspaceHeaderProps) {
  const [apiMode, setApiMode] = useState<ApiMode>('OFFLINE')
  const [isSyncing, setIsSyncing] = useState(false)
  const [syncStatusMessage, setSyncStatusMessage] = useState('')
  const [businesses, setBusinesses] = useState<Business[]>([])
  const [searchQuery, setSearchQuery] = useState('')
  const [searchResults, setSearchResults] = useState<SearchResults>({
    documents: [],
    businesses: [],
    users: [],
    taxRules: [],
  })
  const [showNotifications, setShowNotifications] = useState(false)
  const [showTasks, setShowTasks] = useState(false)
  const [showTenantPicker, setShowTenantPicker] = useState(false)
  const [showCommandBar, setShowCommandBar] = useState(false)
  const [commandInput, setCommandInput] = useState('')
  const [notifications, setNotifications] = useState<NotificationItem[]>([])
  const [tasks, setTasks] = useState<WorkspaceTask[]>([])

  useEffect(() => {
    api.registerStatusChange((mode) => setApiMode(mode))
  }, [])

  useEffect(() => {
    if (user.role === 'SUPER_ADMIN' || user.role === 'ADMIN' || user.role === 'AUDITOR') {
      void api.getBusinesses().then((items) => setBusinesses(items)).catch(() => {})
    }
  }, [user.role])

  useEffect(() => {
    let cancelled = false

    async function loadWorkspaceSignals() {
      const nextNotifications: NotificationItem[] = []
      const nextTasks: WorkspaceTask[] = []

      try {
        const reviewQueue = await api.getReviewQueue()
        if (cancelled) {
          return
        }

        if (reviewQueue.length > 0) {
          nextNotifications.push({
            id: 'review-queue-pending',
            title: 'Review queue requires attention',
            message: `${reviewQueue.length} review item${reviewQueue.length === 1 ? '' : 's'} are waiting for manual action.`,
            type: 'WARNING',
            read: false,
            createdAt: new Date().toISOString(),
          })
          nextTasks.push({
            id: 'resolve-review-queue',
            title: `Resolve ${reviewQueue.length} pending review item${reviewQueue.length === 1 ? '' : 's'}`,
            dueDate: getCurrentFilingDeadline(),
            priority: 'HIGH',
            status: 'PENDING',
            module: 'Review Queue',
          })
        } else {
          nextNotifications.push({
            id: 'review-queue-clear',
            title: 'Review queue is clear',
            message: 'No backend review items are currently pending.',
            type: 'SUCCESS',
            read: false,
            createdAt: new Date().toISOString(),
          })
        }
      } catch {
        nextNotifications.push({
          id: 'review-queue-unavailable',
          title: 'Review queue unavailable',
          message: 'Unable to load live review queue status from the backend.',
          type: 'ERROR',
          read: false,
          createdAt: new Date().toISOString(),
        })
      }

      if (user.mustChangePassword) {
        nextNotifications.push({
          id: 'password-reset-required',
          title: 'Password reset required',
          message: 'Your account is marked to change password on next update.',
          type: 'WARNING',
          read: false,
          createdAt: new Date().toISOString(),
        })
        nextTasks.push({
          id: 'password-reset',
          title: 'Update your workspace password',
          dueDate: new Date().toISOString().slice(0, 10),
          priority: 'HIGH',
          status: 'PENDING',
          module: 'Profile',
        })
      }

      if (user.accessExpiresAt) {
        nextNotifications.push({
          id: 'access-expiry',
          title: 'Access expiry scheduled',
          message: `Current access expires on ${formatDateTime(user.accessExpiresAt)}.`,
          type: 'INFO',
          read: false,
          createdAt: new Date().toISOString(),
        })
      }

      if (user.businessId || activeBusiness?.id) {
        try {
          const preview = await api.getTaxFormPreview(getCurrentReportingFilter('monthly'), undefined, activeBusiness?.id ?? user.businessId ?? undefined)
          if (!cancelled && preview.manualCompletionItems.length > 0) {
            nextTasks.push({
              id: 'tax-form-manual-items',
              title: `Complete ${preview.manualCompletionItems.length} manual Form 4A item${preview.manualCompletionItems.length === 1 ? '' : 's'}`,
              dueDate: getCurrentFilingDeadline(),
              priority: 'MEDIUM',
              status: 'PENDING',
              module: 'Tax Engine',
            })
          }
        } catch {
          // Tax form signals are optional here.
        }
      }

      if (!cancelled) {
        setNotifications(nextNotifications)
        setTasks(nextTasks)
      }
    }

    void loadWorkspaceSignals()

    return () => {
      cancelled = true
    }
  }, [activeBusiness?.id, user.accessExpiresAt, user.businessId, user.mustChangePassword])

  useEffect(() => {
    if (searchQuery.trim().length < 2) {
      setSearchResults({ documents: [], businesses: [], users: [], taxRules: [] })
      return
    }

    const timeoutId = window.setTimeout(() => {
      void api.searchAll(searchQuery, user.role).then(setSearchResults).catch(() => {
        setSearchResults({ documents: [], businesses: [], users: [], taxRules: [] })
      })
    }, 250)

    return () => {
      window.clearTimeout(timeoutId)
    }
  }, [searchQuery, user.role])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setShowCommandBar((current) => !current)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  const unreadCount = useMemo(
    () => notifications.filter((notification) => !notification.read).length,
    [notifications],
  )

  const pendingTaskCount = useMemo(
    () => tasks.filter((task) => task.status === 'PENDING').length,
    [tasks],
  )

  async function handlePingSync() {
    setIsSyncing(true)
    const result = await api.pingBackend()
    setSyncStatusMessage(result.message)
    setIsSyncing(false)
    window.setTimeout(() => setSyncStatusMessage(''), 4000)
  }

  return (
    <header className="sticky top-0 z-40 flex h-16 items-center justify-between border-b border-slate-200 bg-white px-6 shadow-xs">
      <div className="relative w-96">
        <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3">
          <Search className="h-4.5 w-4.5 text-slate-400" />
        </div>
        <input
          type="text"
          value={searchQuery}
          onChange={(event) => setSearchQuery(event.target.value)}
          placeholder="Global search across documents, users, businesses, and rules..."
          className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pl-10 pr-4 text-sm outline-hidden transition focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-100"
        />

        {searchQuery.trim().length >= 2 ? (
          <div className="absolute left-0 top-11 z-50 w-[34rem] rounded-xl border border-slate-200 bg-white p-4 shadow-xl">
            <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Search Results</span>
              <button type="button" onClick={() => setSearchQuery('')} className="text-slate-400 hover:text-slate-600">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="max-h-96 space-y-4 overflow-y-auto pr-1">
              {searchResults.documents.length > 0 ? (
                <div>
                  <h4 className="mb-1 text-[10px] font-bold uppercase tracking-widest text-slate-400">Documents</h4>
                  {searchResults.documents.map((document) => (
                    <button
                      key={document.id}
                      type="button"
                      onClick={() => {
                        onSearchSelect('CloudStack', String(document.id))
                        setSearchQuery('')
                      }}
                      className="flex w-full items-center justify-between rounded-lg p-2 text-left text-xs hover:bg-slate-50"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <FileText className="h-3.5 w-3.5 flex-shrink-0 text-blue-500" />
                        <span className="truncate font-medium text-slate-700">{document.fileName}</span>
                      </div>
                      <span className="text-[10px] text-slate-400">{titleCase(document.reviewStatus || document.documentType)}</span>
                    </button>
                  ))}
                </div>
              ) : null}

              {searchResults.businesses.length > 0 ? (
                <div>
                  <h4 className="mb-1 text-[10px] font-bold uppercase tracking-widest text-slate-400">Businesses</h4>
                  {searchResults.businesses.map((business) => (
                    <button
                      key={business.id}
                      type="button"
                      onClick={() => {
                        onSearchSelect('Businesses', String(business.id))
                        setSearchQuery('')
                      }}
                      className="flex w-full items-center justify-between rounded-lg p-2 text-left text-xs hover:bg-slate-50"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <Briefcase className="h-3.5 w-3.5 flex-shrink-0 text-sky-500" />
                        <span className="truncate font-medium text-slate-700">{business.name}</span>
                      </div>
                      <span className="font-mono text-[10px] text-slate-500">TRN {business.registrationNumber}</span>
                    </button>
                  ))}
                </div>
              ) : null}

              {searchResults.users.length > 0 ? (
                <div>
                  <h4 className="mb-1 text-[10px] font-bold uppercase tracking-widest text-slate-400">Users</h4>
                  {searchResults.users.map((managedUser) => (
                    <button
                      key={managedUser.id}
                      type="button"
                      onClick={() => {
                        onSearchSelect('Users', String(managedUser.id))
                        setSearchQuery('')
                      }}
                      className="flex w-full items-center justify-between rounded-lg p-2 text-left text-xs hover:bg-slate-50"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <UserIcon className="h-3.5 w-3.5 flex-shrink-0 text-amber-500" />
                        <span className="truncate font-medium text-slate-700">{managedUser.fullName}</span>
                      </div>
                      <span className="text-[10px] text-slate-400">{titleCase(managedUser.role)}</span>
                    </button>
                  ))}
                </div>
              ) : null}

              {searchResults.taxRules.length > 0 ? (
                <div>
                  <h4 className="mb-1 text-[10px] font-bold uppercase tracking-widest text-slate-400">Tax Rules</h4>
                  {searchResults.taxRules.map((rule) => (
                    <button
                      key={rule.id}
                      type="button"
                      onClick={() => {
                        onSearchSelect('TaxFlow')
                        setSearchQuery('')
                      }}
                      className="flex w-full items-center justify-between rounded-lg p-2 text-left text-xs hover:bg-slate-50"
                    >
                      <span className="truncate font-medium text-slate-700">{rule.ruleName}</span>
                      <span className="font-mono text-[10px] text-slate-400">{rule.taxPercentage}%</span>
                    </button>
                  ))}
                </div>
              ) : null}

              {!searchResults.documents.length
                && !searchResults.businesses.length
                && !searchResults.users.length
                && !searchResults.taxRules.length ? (
                  <div className="py-6 text-center text-xs text-slate-500">
                    No matching live backend records found for &quot;{searchQuery}&quot;.
                  </div>
                ) : null}
            </div>
          </div>
        ) : null}
      </div>

      <div className="flex items-center gap-4">
        <div className="relative flex items-center gap-2 rounded-full border border-slate-200/80 bg-slate-50 px-3 py-1.5">
          <div className={`h-2 w-2 rounded-full ${apiMode === 'LIVE' ? 'bg-blue-500' : 'bg-amber-500'} animate-pulse`} />
          <span className="text-[11px] font-semibold text-slate-600">
            {apiMode === 'LIVE' ? 'Backend Active' : 'Backend Offline'}
          </span>
          <button type="button" onClick={() => void handlePingSync()} className="rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-600">
            <RefreshCw className={`h-3 w-3 ${isSyncing ? 'animate-spin text-blue-500' : ''}`} />
          </button>
          {syncStatusMessage ? (
            <div className="absolute right-0 top-10 z-50 w-72 rounded-lg border border-slate-200 bg-white p-2.5 text-xs shadow-lg">
              <div className="flex items-start gap-2">
                <Database className="mt-0.5 h-4 w-4 flex-shrink-0 text-blue-500" />
                <div>
                  <p className="font-semibold text-slate-800">Connection Handshake</p>
                  <p className="mt-0.5 text-[11px] text-slate-500">{syncStatusMessage}</p>
                </div>
              </div>
            </div>
          ) : null}
        </div>

        {businesses.length > 0 && (user.role === 'SUPER_ADMIN' || user.role === 'ADMIN' || user.role === 'AUDITOR') ? (
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowTenantPicker((current) => !current)}
              className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Globe className="h-3.5 w-3.5 text-slate-400" />
              <span className="max-w-28 truncate">{activeBusiness?.name || 'Select business'}</span>
              <ChevronDown className="h-3 w-3 text-slate-400" />
            </button>

            {showTenantPicker ? (
              <div className="absolute right-0 top-9 z-50 w-64 rounded-lg border border-slate-200 bg-white py-1 shadow-lg">
                <div className="border-b border-slate-100 px-3 py-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Active Business Context</span>
                </div>
                <div className="max-h-48 overflow-y-auto">
                  {businesses.map((business) => (
                    <button
                      key={business.id}
                      type="button"
                      onClick={() => {
                        onBusinessChange(business)
                        setShowTenantPicker(false)
                      }}
                      className={`flex w-full items-center justify-between px-3 py-2 text-left text-xs hover:bg-slate-50 ${
                        activeBusiness?.id === business.id ? 'bg-blue-50 font-semibold text-blue-700' : 'text-slate-700'
                      }`}
                    >
                      <span>{business.name}</span>
                      <span className="text-[10px] text-slate-400">{titleCase(business.status)}</span>
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        <button type="button" onClick={() => setShowCommandBar(true)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600">
          <Terminal className="h-5 w-5" />
        </button>

        <div className="relative">
          <button type="button" onClick={() => setShowTasks((current) => !current)} className="relative rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600">
            <CheckSquare className="h-5 w-5" />
            {pendingTaskCount > 0 ? (
              <span className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full bg-blue-500 text-[10px] font-bold text-white">
                {pendingTaskCount}
              </span>
            ) : null}
          </button>

          {showTasks ? (
            <div className="absolute right-0 top-9 z-50 w-80 rounded-xl border border-slate-200 bg-white p-4 shadow-xl">
              <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-2">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-800">Task Center</span>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">{pendingTaskCount} Active</span>
              </div>
              <div className="space-y-2.5">
                {tasks.map((task) => (
                  <label key={task.id} className={`flex items-start gap-2.5 rounded-lg border p-2 text-xs ${task.status === 'COMPLETED' ? 'border-slate-100 bg-slate-50 opacity-60' : 'border-slate-200 bg-white'}`}>
                    <input
                      type="checkbox"
                      checked={task.status === 'COMPLETED'}
                      onChange={() => {
                        setTasks((current) => current.map((entry) => (
                          entry.id === task.id
                            ? { ...entry, status: entry.status === 'COMPLETED' ? 'PENDING' : 'COMPLETED' }
                            : entry
                        )))
                      }}
                      className="mt-0.5"
                    />
                    <div className="min-w-0 flex-1">
                      <p className={`font-semibold text-slate-700 ${task.status === 'COMPLETED' ? 'line-through text-slate-400' : ''}`}>{task.title}</p>
                      <p className="mt-1 text-[10px] text-slate-400">{task.module} • Due {task.dueDate}</p>
                    </div>
                  </label>
                ))}
                {tasks.length === 0 ? (
                  <div className="py-4 text-center text-xs text-slate-500">
                    No live workspace tasks right now.
                  </div>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>

        <div className="relative">
          <button type="button" onClick={() => setShowNotifications((current) => !current)} className="relative rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600">
            <Bell className="h-5 w-5" />
            {unreadCount > 0 ? (
              <span className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full bg-rose-500 text-[10px] font-bold text-white">
                {unreadCount}
              </span>
            ) : null}
          </button>

          {showNotifications ? (
            <div className="absolute right-0 top-9 z-50 w-96 rounded-xl border border-slate-200 bg-white p-4 shadow-xl">
              <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-2">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-800">Activity Inbox</span>
                {unreadCount > 0 ? (
                  <button
                    type="button"
                    onClick={() => setNotifications((current) => current.map((notification) => ({ ...notification, read: true })))}
                    className="text-[10px] font-semibold text-blue-600 hover:text-blue-800"
                  >
                    Mark all read
                  </button>
                ) : null}
              </div>
              <div className="space-y-2.5">
                {notifications.map((notification) => (
                  <div key={notification.id} className={`flex items-start gap-2.5 rounded-lg border p-2.5 text-xs ${notification.read ? 'border-slate-100 bg-slate-50 text-slate-600' : 'border-amber-100 bg-amber-50/20 text-slate-800'}`}>
                    <AlertTriangle className={`mt-0.5 h-4 w-4 flex-shrink-0 ${notification.type === 'ERROR' ? 'text-rose-500' : notification.type === 'SUCCESS' ? 'text-blue-500' : 'text-amber-500'}`} />
                    <div className="min-w-0 flex-1">
                      <p className="font-bold">{notification.title}</p>
                      <p className="mt-0.5 text-[11px] text-slate-500">{notification.message}</p>
                      <span className="mt-1 block text-[9px] font-mono text-slate-400">{formatDateTime(notification.createdAt)}</span>
                    </div>
                  </div>
                ))}
                {notifications.length === 0 ? (
                  <div className="py-4 text-center text-xs text-slate-500">
                    No live workspace notifications right now.
                  </div>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {showCommandBar ? (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/40 pt-28 backdrop-blur-xs">
          <div className="w-[40rem] rounded-xl border border-slate-800 bg-slate-900 p-4 text-white shadow-2xl">
            <div className="mb-3 flex items-center justify-between border-b border-slate-800 pb-2">
              <span className="text-xs font-mono uppercase tracking-widest text-slate-400">QuantX Command Terminal</span>
              <button type="button" onClick={() => setShowCommandBar(false)} className="text-slate-500 hover:text-slate-300">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form
              onSubmit={(event) => {
                event.preventDefault()
                const command = commandInput.trim().toLowerCase()
                if (command.includes('cloud')) {
                  onSearchSelect('CloudStack')
                } else if (command.includes('review')) {
                  onSearchSelect('Review Queue')
                } else if (command.includes('tax') || command.includes('form')) {
                  onSearchSelect('TaxFlow')
                } else if (command.includes('profile')) {
                  onSearchSelect('Profile')
                } else if (command.includes('business')) {
                  onSearchSelect('Businesses')
                } else if (command.includes('user')) {
                  onSearchSelect('Users')
                } else if (command.includes('audit')) {
                  onSearchSelect('Audit')
                } else if (command.includes('ping') || command.includes('connect')) {
                  void handlePingSync()
                }
                setCommandInput('')
                setShowCommandBar(false)
              }}
            >
              <input
                autoFocus
                type="text"
                value={commandInput}
                onChange={(event) => setCommandInput(event.target.value)}
                placeholder="Type a command like 'tax engine', 'review queue', or 'ping backend'..."
                className="w-full rounded-lg border border-slate-800 bg-slate-950 p-3 font-mono text-sm text-blue-400 outline-hidden focus:border-blue-500"
              />
            </form>
          </div>
        </div>
      ) : null}
    </header>
  )
}
