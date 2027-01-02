import React from 'react'
import { NavLink } from 'react-router-dom'
import {
  Activity,
  BookOpen,
  Clock,
  FileScan,
  LayoutGrid,
  ShieldAlert,
  X,
} from 'lucide-react'

const navItems = [
  { to: '/dashboard', label: 'Overview', icon: LayoutGrid },
  { to: '/analyze', label: 'Media Analysis', icon: FileScan },
  { to: '/live', label: 'Live Monitor', icon: Activity },
  { to: '/history', label: 'Case History', icon: Clock },
  { to: '/about', label: 'Documentation', icon: BookOpen },
]

export default function Sidebar({ open, onClose }) {
  return (
    <>
      {open && (
        <div
          className="fixed inset-0 z-40 bg-black/65 backdrop-blur-[1px] lg:hidden"
          onClick={onClose}
        />
      )}

      <aside
        className={`fixed lg:sticky top-14 left-0 z-50 h-[calc(100vh-3.5rem)] w-60 shrink-0 border-r border-slate-800/80 bg-navy-950 transition-transform duration-200 flex flex-col justify-between p-3.5 ${
          open ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div>
          <div className="flex items-center justify-between px-2 mb-3 lg:hidden">
            <span className="text-[11px] font-mono text-slate-400 uppercase tracking-wider">Workspace</span>
            <button onClick={onClose} className="p-1 text-slate-400 hover:text-white">
              <X className="w-4 h-4" strokeWidth={1.75} />
            </button>
          </div>

          <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400 px-2.5 mb-2">
            Workspace
          </div>
          <nav className="space-y-0.5">
            {navItems.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                onClick={onClose}
                className={({ isActive }) =>
                  `flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] font-medium transition-colors ${
                    isActive
                      ? 'bg-navy-850/80 text-white border border-slate-800/80'
                      : 'text-slate-400 hover:text-slate-100 hover:bg-navy-850/80 border border-transparent'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <Icon
                      className={`w-4 h-4 shrink-0 ${isActive ? 'text-cyan-400' : 'text-slate-400'}`}
                      strokeWidth={1.75}
                    />
                    <span>{label}</span>
                  </>
                )}
              </NavLink>
            ))}
          </nav>
        </div>

        <div className="rounded-lg border border-slate-800/80 bg-navy-950/75 p-3">
          <div className="flex items-center gap-2 text-slate-100 text-xs font-medium mb-1">
            <ShieldAlert className="w-3.5 h-3.5 text-amber-400 shrink-0" strokeWidth={1.75} />
            <span>Screening Scope</span>
          </div>
          <p className="text-[11px] leading-relaxed text-slate-400">
            Outputs are quantitative screening indicators—not conclusive proof of authenticity or tampering.
          </p>
        </div>
      </aside>
    </>
  )
}
