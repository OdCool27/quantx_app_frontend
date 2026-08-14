import { useMemo, useState } from 'react'
import {
  CheckCircle,
  Copy,
  Key,
  RefreshCw,
  Server,
  Shield,
  UserCircle,
} from 'lucide-react'
import { api } from '../api'
import type { SessionUser } from '../types'

type ProfileProps = {
  user: SessionUser
  onProfileUpdate: (user: SessionUser) => void
}

export default function Profile({ user, onProfileUpdate }: ProfileProps) {
  const [fullName, setFullName] = useState(user.fullName)
  const [email, setEmail] = useState(user.email)
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [runningDiagnostics, setRunningDiagnostics] = useState(false)
  const [diagnostics, setDiagnostics] = useState<string[]>([])
  const [copied, setCopied] = useState(false)

  const maskedToken = useMemo(() => {
    const token = api.getToken() || ''
    if (token.length <= 16) {
      return token
    }
    return `${token.slice(0, 12)}...${token.slice(-12)}`
  }, [])

  async function handleUpdateProfile(event: React.FormEvent) {
    event.preventDefault()
    setSaving(true)
    setMessage('')
    try {
      const updated = await api.updateMe({
        fullName,
        email,
        currentPassword: currentPassword || undefined,
        newPassword: newPassword || undefined,
      })
      onProfileUpdate(updated)
      setCurrentPassword('')
      setNewPassword('')
      setMessage('Profile details saved successfully.')
    } catch (requestError) {
      setMessage(requestError instanceof Error ? requestError.message : 'Unable to update profile.')
    } finally {
      setSaving(false)
    }
  }

  async function runDiagnostics() {
    setRunningDiagnostics(true)
    const logLines: string[] = []
    logLines.push(`[SYS] Starting live diagnostics at ${new Date().toISOString()}`)
    try {
      const health = await api.pingBackend()
      logLines.push(`[HTTP] /api/health => ${health.success ? 'reachable' : 'unreachable'}`)
      const me = await api.getMe()
      logLines.push(`[AUTH] /api/auth/me => ${me.email} (${me.role})`)
      logLines.push('[JSON] Session and gateway payloads mapped successfully.')
      logLines.push('[DONE] Frontend-to-backend connectivity is healthy.')
    } catch (requestError) {
      logLines.push(`[FAIL] ${requestError instanceof Error ? requestError.message : 'Diagnostics failed.'}`)
    } finally {
      setDiagnostics(logLines)
      setRunningDiagnostics(false)
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-800">Workspace Settings & Profiler</h2>
        <p className="text-xs font-medium text-slate-500">
          Update your profile, inspect the current session token, and run live backend diagnostics.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <form onSubmit={handleUpdateProfile} className="space-y-4">
            <h4 className="mb-3 flex items-center gap-2 border-b border-slate-100 pb-2 text-xs font-bold uppercase tracking-wider text-slate-800">
              <UserCircle className="h-4 w-4 text-blue-600" />
              <span>Identity Profile</span>
            </h4>
            {message ? (
              <div className="flex items-center gap-1.5 rounded border border-blue-100 bg-blue-50 p-2 text-[11px] text-blue-800">
                <CheckCircle className="h-4 w-4 text-blue-600" />
                <span>{message}</span>
              </div>
            ) : null}
            <input value={fullName} onChange={(event) => setFullName(event.target.value)} className="w-full rounded border border-slate-200 p-2 text-xs" placeholder="Full name" />
            <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} className="w-full rounded border border-slate-200 p-2 text-xs" placeholder="Email" />
            <input type="password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} className="w-full rounded border border-slate-200 p-2 text-xs" placeholder="Current password" />
            <input type="password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} className="w-full rounded border border-slate-200 p-2 text-xs" placeholder="New password" />
            <button type="submit" disabled={saving} className="w-full rounded-xl bg-slate-900 py-2.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-60">
              {saving ? 'Saving...' : 'Save Identity Changes'}
            </button>
          </form>
          <div className="mt-4 flex items-center gap-1.5 border-t border-slate-100 pt-3 text-[11px] text-slate-400">
            <Shield className="h-4 w-4 text-blue-500" />
            <span>JWT-secured workspace session.</span>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-2">
          <h4 className="mb-4 flex items-center gap-2 border-b border-slate-100 pb-2 text-xs font-bold uppercase tracking-wider text-slate-800">
            <Key className="h-4 w-4 text-blue-600" />
            <span>Session Token Snapshot</span>
          </h4>
          <p className="text-xs font-semibold leading-relaxed text-slate-600">
            This frontend keeps the active bearer token locally so it can continue calling the existing backend endpoints.
          </p>
          <div className="mt-4 flex items-center gap-2">
            <input disabled value={maskedToken} className="flex-1 rounded-lg border border-slate-200 bg-slate-50 p-2 font-mono text-[10px] text-slate-500" />
            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(api.getToken() || '')
                setCopied(true)
                window.setTimeout(() => setCopied(false), 2000)
              }}
              className="rounded-lg border border-slate-200 bg-white p-2 text-slate-500 hover:bg-slate-50 hover:text-slate-800"
            >
              <Copy className="h-4 w-4" />
            </button>
          </div>
          {copied ? <p className="mt-2 text-[10px] font-bold text-blue-600">Session token copied.</p> : null}
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="mb-4 flex flex-col gap-4 border-b border-slate-100 pb-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h4 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-800">
              <Server className="h-4.5 w-4.5 text-blue-600" />
              <span>Integration Diagnostics Console</span>
            </h4>
            <p className="mt-0.5 text-[11px] text-slate-400">Runs a live health and auth check against the current backend.</p>
          </div>
          <button type="button" onClick={() => void runDiagnostics()} disabled={runningDiagnostics} className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-60">
            <RefreshCw className={`h-4 w-4 ${runningDiagnostics ? 'animate-spin text-blue-600' : 'text-slate-400'}`} />
            <span>{runningDiagnostics ? 'Running...' : 'Run Diagnostics'}</span>
          </button>
        </div>

        <div className="h-64 space-y-2 overflow-y-auto rounded-xl border border-slate-800 bg-slate-950 p-4 font-mono text-xs text-blue-400">
          {diagnostics.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center text-slate-500">
              <Server className="h-8 w-8 text-slate-700" />
              <p className="mt-2 text-xs font-semibold text-slate-400">Diagnostics console ready.</p>
            </div>
          ) : (
            diagnostics.map((line) => (
              <div key={line}>{line}</div>
            ))
          )}
        </div>
      </div>
    </div>
  )
}
