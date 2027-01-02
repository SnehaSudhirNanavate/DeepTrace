import React from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { AlertTriangle, CheckCircle2, Clock, Info, Waves } from 'lucide-react'
import { formatScore } from '../utils/helpers'

export default function LipSyncGraph({ lipsync, onSeek }) {
  if (!lipsync || !lipsync.available) {
    return (
      <div className="glass-panel p-6 text-center space-y-2">
        <Waves className="w-8 h-8 text-slate-400 mx-auto" />
        <p className="text-sm font-medium text-slate-100">Lip-Sync Analysis: NOT AVAILABLE</p>
        <p className="text-xs text-slate-400 max-w-lg mx-auto">
          {lipsync?.reason || 'Insufficient audio or facial landmark data to evaluate lip synchronization.'}
        </p>
      </div>
    )
  }

  const timeline = lipsync.timeline || []
  const segments = lipsync.segments || []
  const suspicious = lipsync.suspicious_segments || []
  const lagCurve = lipsync.lag_curve || []

  const statusBadge = (status) => {
    if (status === 'consistent') return 'border-emerald-400/35 bg-emerald-500/10 text-emerald-300'
    if (status === 'suspicious') return 'border-rose-400/35 bg-rose-500/10 text-rose-300'
    if (status === 'minor_variance') return 'border-amber-400/35 bg-amber-500/10 text-amber-300'
    return 'border-slate-700/70 bg-navy-850/80 text-slate-300'
  }

  return (
    <div className="space-y-5">
      {/* Top metrics row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="glass-subtle p-3.5">
          <div className="text-[10px] font-mono uppercase text-slate-400">Lip-Sync Consistency</div>
          <div className="text-xl font-display font-semibold text-cyan-400 mt-1">
            {formatScore(lipsync.lip_sync_score)}
          </div>
        </div>
        <div className="glass-subtle p-3.5">
          <div className="text-[10px] font-mono uppercase text-slate-400">Zero-Lag Corr (r)</div>
          <div className="text-xl font-display font-semibold text-slate-100 mt-1">
            {lipsync.global_correlation !== null && lipsync.global_correlation !== undefined
              ? lipsync.global_correlation.toFixed(2)
              : 'N/A'}
          </div>
        </div>
        <div className="glass-subtle p-3.5">
          <div className="text-[10px] font-mono uppercase text-slate-400">Estimated Offset</div>
          <div className="text-xl font-display font-semibold text-slate-100 mt-1">
            {lipsync.best_lag_seconds !== null && lipsync.best_lag_seconds !== undefined
              ? `${lipsync.best_lag_seconds >= 0 ? '+' : ''}${lipsync.best_lag_seconds.toFixed(2)}s`
              : 'N/A'}
          </div>
        </div>
        <div className="glass-subtle p-3.5">
          <div className="text-[10px] font-mono uppercase text-slate-400">Suspicious Intervals</div>
          <div className={`text-xl font-display font-bold mt-1 ${suspicious.length ? 'text-rose-300' : 'text-emerald-300'}`}>
            {suspicious.length}
          </div>
        </div>
      </div>

      {/* Main Mouth vs Audio synchronization timeline */}
      <div className="glass-panel p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h4 className="font-display font-semibold text-white text-sm">
              Mouth Movement vs. Audio Energy Timeline
            </h4>
            <p className="text-xs text-slate-400">
              Normalized MediaPipe MAR activity (cyan) compared with Librosa RMS speech energy (purple). Rose bands mark possible mismatches.
            </p>
          </div>
          <span className="cyber-badge border-cyan-400/25 bg-cyan-500/15 text-cyan-300">
            {lipsync.syncnet_available ? 'SyncNet Active' : 'Correlation Mode'}
          </span>
        </div>

        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={timeline}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey="t" stroke="#a78bfa" fontSize={11} tickFormatter={(v) => `${v}s`} />
              <YAxis stroke="#a78bfa" fontSize={11} domain={[0, 1]} />
              <Tooltip
                contentStyle={{ backgroundColor: '#0b1224', border: '1px solid rgba(34,211,238,0.35)', borderRadius: 10, fontSize: 12 }}
                labelFormatter={(v) => `Time: ${v}s`}
              />
              {suspicious.map((seg, i) => (
                <ReferenceArea
                  key={i}
                  x1={seg.start}
                  x2={seg.end}
                  fill="#f43f5e"
                  fillOpacity={0.18}
                  stroke="#c45f55"
                  strokeOpacity={0.35}
                />
              ))}
              <Line type="monotone" dataKey="mouth" stroke="#22d3ee" dot={false} strokeWidth={2.0} name="Mouth Movement (MAR)" />
              <Line type="monotone" dataKey="audio" stroke="#a78bfa" dot={false} strokeWidth={1.8} name="Audio Energy (RMS)" />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Cross-correlation lag curve */}
      {lagCurve.length > 0 && (
        <div className="glass-panel p-5">
          <h4 className="font-display font-semibold text-white text-sm mb-1">
            Audio-Video Cross-Correlation Across Time Lags (±1.0s)
          </h4>
          <p className="text-xs text-slate-400 mb-3">
            Peaks near 0.0s indicate tighter temporal alignment; shifted peaks suggest possible A/V offset or latency.
          </p>
          <div className="h-44 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={lagCurve}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="lag_sec" stroke="#a78bfa" fontSize={11} tickFormatter={(v) => `${v}s`} />
                <YAxis stroke="#a78bfa" fontSize={11} domain={[-1, 1]} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#0b1224', border: '1px solid rgba(34,211,238,0.35)', borderRadius: 10, fontSize: 12 }}
                  labelFormatter={(v) => `Lag: ${v}s`}
                />
                <Bar dataKey="correlation" name="Pearson r" radius={[3, 3, 0, 0]}>
                  {lagCurve.map((entry, idx) => (
                    <Cell
                      key={idx}
                      fill={
                        Math.abs(entry.lag_sec - lipsync.best_lag_seconds) < 0.01
                          ? '#22d3ee'
                          : entry.correlation > 0
                          ? '#a78bfa'
                          : '#f43f5e'
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Clickable Segment Timeline */}
      <div className="glass-panel p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-cyan-400" />
            <h4 className="font-display font-semibold text-white text-sm">
              Synchronization Segment Timeline
            </h4>
          </div>
          {onSeek && <span className="text-[11px] text-slate-400">Click a timestamp to jump in video</span>}
        </div>

        <div className="space-y-2">
          {segments.map((seg, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => onSeek?.(seg.start)}
              className="w-full text-left glass-subtle p-3.5 hover:border-cyan-400/45 transition flex flex-col sm:flex-row sm:items-center justify-between gap-2"
            >
              <div className="flex items-start gap-3">
                {seg.status === 'suspicious' ? (
                  <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                )}
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-cyan-300">{seg.range_label}</span>
                    <span className={`cyber-badge text-[10px] ${statusBadge(seg.status)}`}>
                      {seg.status.replace('_', ' ').toUpperCase()}
                    </span>
                  </div>
                  <p className="text-xs text-slate-100 mt-1">{seg.label}</p>
                  <p className="text-[11px] text-slate-400">{seg.detail}</p>
                </div>
              </div>
              <div className="text-xs font-mono text-slate-300 shrink-0">
                r = {seg.avg_correlation.toFixed(2)}
              </div>
            </button>
          ))}
        </div>

        <div className="pt-3 border-t border-slate-800/80 space-y-2">
          <p className="text-xs text-slate-300 leading-relaxed">{lipsync.explanation}</p>
          <div className="flex items-start gap-2 text-xs text-amber-200 bg-amber-500/10 border border-amber-400/35 rounded-xl p-3">
            <Info className="w-4 h-4 shrink-0 text-amber-300 mt-0.5" />
            <span>{lipsync.limitation}</span>
          </div>
          {lipsync.syncnet_note && (
            <p className="text-[11px] font-mono text-slate-400">{lipsync.syncnet_note}</p>
          )}
        </div>
      </div>
    </div>
  )
}
