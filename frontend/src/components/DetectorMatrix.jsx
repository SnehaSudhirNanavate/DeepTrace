import React from 'react'
import { AlertTriangle, CheckCircle2, Cpu, HelpCircle, MinusCircle } from 'lucide-react'
import { formatScore } from '../utils/helpers'

export default function DetectorMatrix({ detectors = [] }) {
  if (!detectors || detectors.length === 0) return null

  const statusMeta = (status) => {
    if (status === 'ok') {
      return {
        label: 'ALIGNED / OK',
        cls: 'border-emerald-400/35 bg-emerald-500/10 text-emerald-300',
        bar: 'bg-gradient-to-r from-emerald-500 to-cyan-400',
        Icon: CheckCircle2,
      }
    }
    if (status === 'suspicious') {
      return {
        label: 'FLAGGED',
        cls: 'border-rose-400/40 bg-rose-500/15 text-rose-300',
        bar: 'bg-gradient-to-r from-rose-500 to-orange-400',
        Icon: AlertTriangle,
      }
    }
    if (status === 'warn') {
      return {
        label: 'BORDERLINE',
        cls: 'border-amber-400/35 bg-amber-500/10 text-amber-300',
        bar: 'bg-gradient-to-r from-amber-500 to-yellow-400',
        Icon: HelpCircle,
      }
    }
    if (status === 'not_installed') {
      return {
        label: 'NOT INSTALLED',
        cls: 'border-purple-400/30 bg-purple-500/10 text-purple-300',
        bar: 'bg-slate-700',
        Icon: MinusCircle,
      }
    }
    return {
      label: 'N/A',
      cls: 'border-slate-600/50 bg-slate-800/60 text-slate-400',
      bar: 'bg-slate-700',
      Icon: MinusCircle,
    }
  }

  return (
    <div className="glass-panel p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Cpu className="w-4 h-4 text-cyan-400" />
          <h4 className="font-display font-semibold text-white text-sm">
            Multi-Detector Consensus Matrix
          </h4>
        </div>
        <span className="text-[11px] font-mono text-slate-400">
          Inspired by ensemble forensic benchmarking · real executed modules only
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-slate-800 text-[10px] font-mono uppercase tracking-wider text-slate-400">
              <th className="py-2.5 pr-4">Detector / Module</th>
              <th className="py-2.5 pr-4">Modality</th>
              <th className="py-2.5 pr-4">Weight</th>
              <th className="py-2.5 pr-4 w-44">Measured Score</th>
              <th className="py-2.5 pr-4">Status</th>
              <th className="py-2.5">Key Finding</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60">
            {detectors.map((det) => {
              const st = statusMeta(det.status)
              const StIcon = st.Icon
              const hasScore = det.score !== null && det.score !== undefined
              return (
                <tr key={det.id} className="hover:bg-navy-850/40 transition">
                  <td className="py-3 pr-4">
                    <div className="font-semibold text-slate-100">{det.name}</div>
                    <div className="text-[10px] font-mono text-slate-400">{det.engine}</div>
                  </td>
                  <td className="py-3 pr-4 font-mono text-slate-300">{det.modality}</td>
                  <td className="py-3 pr-4 font-mono text-slate-400 whitespace-nowrap">{det.weight}</td>
                  <td className="py-3 pr-4">
                    <div className="flex items-center gap-2.5">
                      <div className="flex-1 h-1.5 rounded-full bg-navy-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${st.bar}`}
                          style={{ width: hasScore ? `${Math.max(4, Math.min(100, det.score))}%` : '0%' }}
                        />
                      </div>
                      <span className="font-mono text-[11px] text-slate-200 w-12 text-right">
                        {hasScore ? formatScore(det.score) : '—'}
                      </span>
                    </div>
                  </td>
                  <td className="py-3 pr-4 whitespace-nowrap">
                    <span className={`cyber-badge text-[10px] ${st.cls}`}>
                      <StIcon className="w-3 h-3" />
                      {st.label}
                    </span>
                  </td>
                  <td className="py-3 text-slate-300 max-w-xs">{det.finding}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
