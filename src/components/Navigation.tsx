import type { ReactNode } from 'react'
import {
  Building2,
  CloudLightning,
  FileCheck2,
  History,
  LayoutDashboard,
  LogOut,
  Receipt,
  SearchCode,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  UserCircle2,
  Users2,
} from 'lucide-react'
import { api, titleCase } from '../api'
import type { SessionUser, UserRole } from '../types'

type NavigationProps = {
  activeSection: string
  onSectionChange: (section: string) => void
  user: SessionUser
  onLogout: () => void
}

export default function Navigation({
  activeSection,
  onSectionChange,
  user,
  onLogout,
}: NavigationProps) {
  const generalItems = [
    { id: 'Overview', name: 'Overview', icon: LayoutDashboard },
    { id: 'CloudStack', name: 'CloudStack', icon: CloudLightning },
    { id: 'TaxFlow', name: 'Tax Engine', icon: Receipt },
    { id: 'Review Queue', name: 'Review Queue', icon: FileCheck2 },
  ]

  const adminItems = [
    { id: 'Businesses', name: 'Businesses', icon: Building2, roles: ['SUPER_ADMIN', 'ADMIN'] as UserRole[] },
    { id: 'Users', name: 'Platform Users', icon: Users2, roles: ['SUPER_ADMIN', 'ADMIN'] as UserRole[] },
    { id: 'Audit', name: 'Audit Tracker', icon: History, roles: ['SUPER_ADMIN'] as UserRole[] },
  ]

  const roleBadgeClasses: Record<UserRole, string> = {
    SUPER_ADMIN: 'border-amber-200 bg-amber-100 text-amber-900',
    ADMIN: 'border-sky-200 bg-sky-100 text-sky-900',
    CLIENT: 'border-blue-200 bg-blue-100 text-blue-950',
    AUDITOR: 'border-purple-200 bg-purple-100 text-purple-900',
  }

  const roleIcon: Record<UserRole, ReactNode> = {
    SUPER_ADMIN: <ShieldCheck className="h-3.5 w-3.5 text-amber-700" />,
    ADMIN: <ShieldAlert className="h-3.5 w-3.5 text-sky-700" />,
    CLIENT: <UserCheck className="h-3.5 w-3.5 text-blue-700" />,
    AUDITOR: <SearchCode className="h-3.5 w-3.5 text-purple-700" />,
  }

  return (
    <aside className="flex h-screen w-64 flex-col border-r border-slate-200 bg-slate-900 text-slate-300">
      <div className="flex h-16 items-center gap-2.5 border-b border-slate-800 px-6">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-blue-500 to-blue-700 text-white shadow-md shadow-blue-500/20">
          <span className="font-mono text-xl font-extrabold tracking-tighter">Q</span>
        </div>
        <div>
          <h1 className="text-base font-bold tracking-tight text-white">
            Quant<span className="text-blue-400">X</span>
          </h1>
          <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-500">Financial Ops</p>
        </div>
      </div>

      <nav className="flex-1 space-y-6 overflow-y-auto px-4 py-6">
        <div className="space-y-1">
          <p className="px-3 text-[10px] font-bold uppercase tracking-wider text-slate-500">Core Operations</p>
          {generalItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onSectionChange(item.id)}
              className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-xs font-semibold transition ${
                activeSection === item.id
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-400 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <item.icon className={`h-4.5 w-4.5 ${activeSection === item.id ? 'text-white' : 'text-slate-500'}`} />
              <span>{item.name}</span>
            </button>
          ))}
        </div>

        {adminItems.some((item) => item.roles.includes(user.role)) ? (
          <div className="space-y-1">
            <p className="px-3 text-[10px] font-bold uppercase tracking-wider text-slate-500">System Admin</p>
            {adminItems.filter((item) => item.roles.includes(user.role)).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onSectionChange(item.id)}
                className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-xs font-semibold transition ${
                  activeSection === item.id
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <item.icon className={`h-4.5 w-4.5 ${activeSection === item.id ? 'text-white' : 'text-slate-500'}`} />
                <span>{item.name}</span>
              </button>
            ))}
          </div>
        ) : null}

        <div className="space-y-1">
          <p className="px-3 text-[10px] font-bold uppercase tracking-wider text-slate-500">Workspace</p>
          <button
            type="button"
            onClick={() => onSectionChange('Profile')}
            className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-xs font-semibold transition ${
              activeSection === 'Profile'
                ? 'bg-blue-600 text-white'
                : 'text-slate-400 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <UserCircle2 className={`h-4.5 w-4.5 ${activeSection === 'Profile' ? 'text-white' : 'text-slate-500'}`} />
            <span>User Profile</span>
          </button>
        </div>
      </nav>

      <div className="border-t border-slate-800 p-4">
        <div className="rounded-xl border border-slate-800/60 bg-slate-950 p-3.5">
          <div className="flex items-start gap-2">
            <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full border border-slate-700 bg-slate-800 text-xs font-bold text-white">
              {user.fullName.split(' ').map((part) => part[0]).join('').slice(0, 2)}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-bold text-white">{user.fullName}</p>
              <p className="mt-0.5 truncate text-[10px] text-slate-500">{user.email}</p>
              <div className={`mt-2 inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider ${roleBadgeClasses[user.role]}`}>
                {roleIcon[user.role]}
                <span>{titleCase(user.role)}</span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              api.logout()
              onLogout()
            }}
            className="mt-3.5 flex w-full items-center justify-center gap-2 rounded-lg border border-slate-800 bg-slate-900 py-1.5 text-xs font-semibold text-rose-400 transition hover:bg-rose-500 hover:text-white"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign Out Session</span>
          </button>
        </div>
      </div>
    </aside>
  )
}
