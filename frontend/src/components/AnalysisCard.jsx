import React from 'react'
import { getScoreBarColor, getScoreColor } from '../utils/helpers'

export default function AnalysisCard({
  title,
  value,
  subtitle,
  icon: Icon,
  accent = 'cyan',
  score = undefined,
  children,
  className = '',
}) {
  const accentMap = {
    cyan: 'text-cyan-400 bg-navy-950 border-slate-800/80',
    blue: 'text-cyan-300 bg-navy-950 border-slate-800/80',
    purple: 'text-slate-300 bg-navy-950 border-slate-800/80',
    emerald: 'text-emerald-400 bg-navy-950 border-emerald-500/25',
    rose: 'text-rose-400 bg-navy-950 border-rose-500/25',
    amber: 'text-amber-400 bg-navy-950 border-amber-500/25',
  }

  const iconCls = accentMap[accent] || accentMap.cyan

  return (
    <div className={`glass-panel p-5 ${className}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-mono uppercase tracking-wider text-slate-400">{title}</p>
          {value !== undefined && (
            <div className={`mt-2 text-2xl sm:text-[28px] font-display font-semibold tracking-tight ${score !== undefined ? getScoreColor(score) : 'text-white'}`}>
              {value}
            </div>
          )}
          {subtitle && <p className="mt-1 text-xs text-slate-400">{subtitle}</p>}
        </div>
        {Icon && (
          <div className={`p-2 rounded-lg border shrink-0 ${iconCls}`}>
            <Icon className="w-4 h-4" strokeWidth={1.75} />
          </div>
        )}
      </div>

      {score !== undefined && (
        <div className="mt-4">
          <div className="h-1.5 w-full rounded-full bg-navy-850/80 overflow-hidden">
            <div
              className={`h-full rounded-full bg-gradient-to-r transition-all duration-500 ${getScoreBarColor(score)}`}
              style={{ width: score === null ? '0%' : `${Math.max(4, Math.min(100, score))}%` }}
            />
          </div>
        </div>
      )}

      {children && <div className="mt-4">{children}</div>}
    </div>
  )
}
