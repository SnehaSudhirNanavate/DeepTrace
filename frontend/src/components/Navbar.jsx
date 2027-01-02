import React from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ArrowUpRight, Menu, Radio, Upload } from 'lucide-react'
import Logo from './Logo'

export default function Navbar({ onToggleSidebar, backendStatus }) {
  const location = useLocation()
  const isLanding = location.pathname === '/'

  return (
    <header className="sticky top-0 z-40 h-14 border-b border-slate-800/80 bg-navy-950/90 backdrop-blur-md">
      <div className="h-full max-w-[1600px] mx-auto px-4 sm:px-6 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          {!isLanding && (
            <button
              onClick={onToggleSidebar}
              className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-navy-850/80 transition"
              aria-label="Toggle sidebar"
            >
              <Menu className="w-5 h-5" strokeWidth={1.75} />
            </button>
          )}
          <Link to="/" className="hover:opacity-90 transition">
            <Logo size={32} subtitle={!isLanding} />
          </Link>
        </div>

        {isLanding ? (
          <nav className="hidden md:flex items-center gap-7 text-[13px] font-medium text-slate-400">
            <a href="#capabilities" className="hover:text-slate-100 transition">Capabilities</a>
            <a href="#pipeline" className="hover:text-slate-100 transition">Methodology</a>
            <Link to="/dashboard" className="hover:text-slate-100 transition">Console</Link>
            <Link to="/live" className="hover:text-slate-100 transition">Live Monitor</Link>
            <Link to="/about" className="hover:text-slate-100 transition">Documentation</Link>
          </nav>
        ) : (
          <div className="hidden md:flex items-center gap-2 text-[11px] font-mono">
            <span
              className={`cyber-badge ${
                backendStatus === 'online'
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                  : backendStatus === 'offline'
                  ? 'border-rose-500/30 bg-rose-500/10 text-rose-300'
                  : 'border-slate-800/80 bg-navy-850/80 text-slate-400'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  backendStatus === 'online'
                    ? 'bg-emerald-400'
                    : backendStatus === 'offline'
                    ? 'bg-rose-400'
                    : 'bg-slate-400'
                }`}
              />
              {backendStatus === 'online'
                ? 'API Connected'
                : backendStatus === 'offline'
                ? 'API Offline'
                : 'Connecting'}
            </span>
          </div>
        )}

        <div className="flex items-center gap-2">
          {isLanding ? (
            <>
              <Link to="/dashboard" className="btn-ghost hidden sm:inline-flex py-1.5 px-3 text-[13px]">
                Open Console
                <ArrowUpRight className="w-3.5 h-3.5" strokeWidth={1.75} />
              </Link>
              <Link to="/analyze" className="btn-primary py-1.5 px-3.5 text-[13px]">
                <Upload className="w-3.5 h-3.5" strokeWidth={1.75} />
                Analyze Media
              </Link>
            </>
          ) : (
            <>
              <Link to="/live" className="btn-secondary hidden sm:inline-flex py-1.5 px-3 text-xs">
                <Radio className="w-3.5 h-3.5 text-cyan-400" strokeWidth={1.75} />
                Live
              </Link>
              <Link to="/analyze" className="btn-primary py-1.5 px-3.5 text-xs">
                <Upload className="w-3.5 h-3.5" strokeWidth={1.75} />
                New Scan
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  )
}
