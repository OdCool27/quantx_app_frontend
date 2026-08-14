import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import {
  Database,
  Lock,
  Mail,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react'
import { api } from './api'
import type { Business, PlatformOverview, SessionUser } from './types'
import Navigation from './components/Navigation'
import WorkspaceHeader from './components/WorkspaceHeader'
import Overview from './components/Overview'
import CloudStack from './components/CloudStack'
import ReviewQueue from './components/ReviewQueue'
import TaxFlow from './components/TaxFlow'
import AdminModules from './components/AdminModules'
import Profile from './components/Profile'

export default function App() {
  const [booting, setBooting] = useState(true)
  const [platform, setPlatform] = useState<PlatformOverview | null>(null)
  const [user, setUser] = useState<SessionUser | null>(null)
  const [activeSection, setActiveSection] = useState('Overview')
  const [activeBusiness, setActiveBusiness] = useState<Business | null>(null)
  const [workspaceRevision, setWorkspaceRevision] = useState(0)
  const [highlightId, setHighlightId] = useState<string | undefined>(undefined)
  const [loginEmail, setLoginEmail] = useState('')
  const [loginPassword, setLoginPassword] = useState('')
  const [loggingIn, setLoggingIn] = useState(false)
  const [loginError, setLoginError] = useState('')

  useEffect(() => {
    let cancelled = false

    async function bootstrap() {
      try {
        const platformResponse = await api.getPlatform()
        if (!cancelled) {
          setPlatform(platformResponse)
        }
      } catch {
        if (!cancelled) {
          setPlatform(null)
        }
      }

      if (!api.hasToken()) {
        if (!cancelled) {
          setBooting(false)
        }
        return
      }

      try {
        const session = await api.getMe()
        if (cancelled) {
          return
        }
        setUser(session)
        await hydrateActiveBusiness(session, cancelled)
      } catch {
        api.logout()
      } finally {
        if (!cancelled) {
          setBooting(false)
        }
      }
    }

    void bootstrap()

    return () => {
      cancelled = true
    }
  }, [])

  async function hydrateActiveBusiness(session: SessionUser, cancelled = false) {
    if (session.businessId && session.businessName) {
      setActiveBusiness((current) => current ?? {
        id: session.businessId as number,
        name: session.businessName || 'Workspace business',
        registrationNumber: '',
        primaryEmail: '',
        primaryPhoneNumber: '',
        address: '',
        subscriptionPlanId: 0,
        subscriptionName: '',
        subscriptionStartDate: null,
        subscriptionRenewalDate: null,
        subscriptionStatus: null,
        billingReference: null,
        storageAllocationMb: null,
        storageUsedMb: null,
        status: 'ACTIVE',
      })
    }

    if (session.role === 'SUPER_ADMIN' || session.role === 'ADMIN' || session.role === 'AUDITOR') {
      try {
        const businesses = await api.getBusinesses()
        if (!cancelled && businesses.length > 0 && session.businessId) {
          setActiveBusiness(
            businesses.find((business) => business.id === session.businessId)
            || null,
          )
        }
      } catch {
        // Keep session business fallback when available.
      }
    }
  }

  async function handleLoginSubmit(event: React.FormEvent) {
    event.preventDefault()
    setLoggingIn(true)
    setLoginError('')

    try {
      const response = await api.login(loginEmail, loginPassword)
      setUser(response.user)
      setActiveSection('Overview')
      setHighlightId(undefined)
      await hydrateActiveBusiness(response.user)
    } catch (error) {
      setLoginError(error instanceof Error ? error.message : 'Unable to sign in right now.')
    } finally {
      setLoggingIn(false)
    }
  }

  function handleLogout() {
    api.logout()
    setUser(null)
    setActiveBusiness(null)
    setActiveSection('Overview')
    setHighlightId(undefined)
  }

  function handleSearchSelect(section: string, itemId?: string) {
    setActiveSection(section)
    setHighlightId(itemId)
  }

  if (booting) {
    return (
      <div className="flex h-screen w-screen flex-col items-center justify-center gap-4 bg-slate-950 text-white">
        <RefreshCw className="h-8 w-8 animate-spin text-blue-500" />
        <span className="font-mono text-xs font-semibold tracking-widest text-slate-400">
          BOOTING QUANTX WORKSPACE...
        </span>
      </div>
    )
  }

  return (
    <div className="h-screen w-screen overflow-hidden bg-slate-50 text-slate-600 antialiased">
      <AnimatePresence mode="wait">
        {!user ? (
          <motion.div
            key="login-screen"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="flex h-full w-full flex-col bg-slate-950 lg:flex-row"
          >
            <div className="relative hidden flex-1 flex-col justify-between overflow-hidden border-r border-slate-900 bg-linear-to-br from-slate-900 via-slate-950 to-blue-950/60 p-12 text-white lg:flex">
              <div className="absolute right-0 top-0 h-96 w-96 translate-x-24 -translate-y-24 rounded-full bg-blue-500/10 blur-3xl" />

              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-2xl font-black text-white">Q</div>
                <div>
                  <h1 className="text-lg font-black tracking-tight">QuantX</h1>
                  <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500">
                    Financial Operations Platform
                  </p>
                </div>
              </div>

              <div className="max-w-md space-y-4">
                <h2 className="text-3xl font-bold tracking-tight">
                  Jamaican GCT operations, CloudStack ingestion, and tenant-safe controls in one workspace.
                </h2>
                <p className="text-sm font-semibold leading-relaxed text-slate-400">
                  The redesigned frontend is now wired to the live Spring Boot backend, preserving existing
                  uploads, review flows, tax reporting, and administrative controls.
                </p>
              </div>

              <div className="space-y-4">
                {platform?.modules?.length ? (
                  <div className="grid grid-cols-2 gap-2">
                    {platform.modules.slice(0, 4).map((module) => (
                      <div key={module.name} className="rounded-xl border border-slate-800 bg-slate-950/50 p-3">
                        <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500">
                          {module.enabled ? 'Enabled' : 'Offline'}
                        </p>
                        <p className="mt-1 text-xs font-bold text-white">{module.name}</p>
                        <p className="mt-1 text-[11px] text-slate-400">{module.description}</p>
                      </div>
                    ))}
                  </div>
                ) : null}
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
                  <Database className="h-4 w-4 text-blue-500" />
                  <span>QuantX live frontend over `/api` with JWT-secured backend communication.</span>
                </div>
              </div>
            </div>

            <div className="flex h-full w-full items-center justify-center bg-slate-950 p-8 text-slate-300 lg:max-w-lg">
              <div className="w-full max-w-sm space-y-6">
                <div>
                  <h3 className="text-xl font-bold tracking-tight text-white">Secure Workspace Access</h3>
                  <p className="mt-1 text-xs font-semibold text-slate-400">
                    Sign in with credentials that exist in the current backend environment.
                  </p>
                </div>

                {loginError ? (
                  <div className="flex items-start gap-2 rounded-lg border border-rose-900 bg-rose-500/10 p-3 text-xs text-rose-400">
                    <ShieldAlert className="mt-0.5 h-4 w-4 flex-shrink-0" />
                    <span>{loginError}</span>
                  </div>
                ) : null}

                <form onSubmit={handleLoginSubmit} className="space-y-4">
                  <div>
                    <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Workspace Email
                    </label>
                    <div className="relative">
                      <input
                        type="email"
                        required
                        value={loginEmail}
                        onChange={(event) => setLoginEmail(event.target.value)}
                        className="w-full rounded-lg border border-slate-800 bg-slate-900/50 p-2.5 pl-10 text-xs text-white outline-hidden focus:border-blue-500"
                      />
                      <Mail className="absolute left-3 top-3 h-4 w-4 text-slate-500" />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Password
                    </label>
                    <div className="relative">
                      <input
                        type="password"
                        required
                        value={loginPassword}
                        onChange={(event) => setLoginPassword(event.target.value)}
                        className="w-full rounded-lg border border-slate-800 bg-slate-900/50 p-2.5 pl-10 text-xs text-white outline-hidden focus:border-blue-500"
                      />
                      <Lock className="absolute left-3 top-3 h-4 w-4 text-slate-500" />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loggingIn}
                    className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 p-2.5 text-xs font-bold text-white transition hover:bg-blue-700 disabled:opacity-60"
                  >
                    {loggingIn ? (
                      <RefreshCw className="h-4 w-4 animate-spin" />
                    ) : (
                      <Lock className="h-4 w-4" />
                    )}
                    <span>{loggingIn ? 'Starting session...' : 'Sign In'}</span>
                  </button>
                </form>

              </div>
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="workspace"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="flex h-full w-full"
          >
            <Navigation
              activeSection={activeSection}
              onSectionChange={(section) => {
                setActiveSection(section)
                setHighlightId(undefined)
              }}
              user={user}
              onLogout={handleLogout}
            />

            <div className="flex h-full flex-1 flex-col overflow-hidden bg-slate-50/60">
              <WorkspaceHeader
                user={user}
                activeBusiness={activeBusiness}
                onBusinessChange={setActiveBusiness}
                onSearchSelect={handleSearchSelect}
              />

              <main className="flex-1 overflow-y-auto p-6">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={activeSection}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ duration: 0.18 }}
                  >
                    {activeSection === 'Overview' ? (
                      <Overview user={user} onNavigate={setActiveSection} />
                    ) : null}
                    {activeSection === 'CloudStack' ? (
                      <CloudStack
                        user={user}
                        highlightId={highlightId}
                        onNavigateToReview={() => setActiveSection('Review Queue')}
                      />
                    ) : null}
                    {activeSection === 'Review Queue' ? <ReviewQueue user={user} /> : null}
                    {activeSection === 'TaxFlow' ? (
                      <TaxFlow user={user} activeBusiness={activeBusiness} workspaceRevision={workspaceRevision} />
                    ) : null}
                    {activeSection === 'Businesses' || activeSection === 'Users' || activeSection === 'Audit' ? (
                      <AdminModules
                        user={user}
                        activeAdminSection={activeSection as 'Businesses' | 'Users' | 'Audit'}
                        onSectionChange={setActiveSection}
                        highlightItemId={highlightId}
                        onBusinessMutation={(businessId) => {
                          if (activeBusiness?.id === businessId) {
                            setWorkspaceRevision((current) => current + 1)
                            void api.getBusinesses().then((items) => {
                              const refreshed = items.find((item) => item.id === businessId)
                              if (refreshed) {
                                setActiveBusiness(refreshed)
                              } else {
                                setActiveBusiness(null)
                              }
                            }).catch(() => {})
                          }
                        }}
                      />
                    ) : null}
                    {activeSection === 'Profile' ? (
                      <Profile user={user} onProfileUpdate={setUser} />
                    ) : null}
                  </motion.div>
                </AnimatePresence>
              </main>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
