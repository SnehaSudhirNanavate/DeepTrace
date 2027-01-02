import React from 'react'
import { formatDuration } from '../utils/helpers'

export default function ForensicTimeline({ segments = [], duration = 0, onSeek }) {
  if (!segments || segments.length === 0) return null

  const totalDur = Math.max(
    Number(duration || 0),
    ...segments.map((s) => Number(s.end || 0)),
    1
  )

  const segColor = (status) => {
    if (status === 'consistent') return 'bg-emerald-500/80 hover:bg-emerald-400'
    if (status === 'suspicious') return 'bg-rose-500/90 hover:bg-rose-400'
    if (status === 'minor_variance') return 'bg-amber-500/80 hover:bg-amber-400'
    if (status === 'no_face') return 'bg-purple-500/55 hover:bg-purple-400'
    return 'bg-slate-600/60 hover:bg-slate-500'
  }

  return (
    <div className="glass-panel p-4 sm:p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="font-display font-semibold text-white text-sm">
            Forensic Segment Scrubber Timeline
          </h4>
          <p className="text-xs text-slate-400">
            Color-coded temporal risk map across the clip{onSeek ? ' — click any band to jump in video' : ''}.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-[10px] font-mono text-slate-400">
          <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-emerald-500/80" /> Consistent</span>
          <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-amber-500/80" /> Variance</span>
          <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-rose-500/90" /> Suspicious</span>
          <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-slate-600/70" /> Low Speech</span>
        </div>
      </div>

      <div className="relative h-9 rounded-lg overflow-hidden bg-navy-950 border border-cyan-400/20 flex w-full">
        {segments.map((seg, i) => {
          const widthPct = Math.max(1.5, ((Number(seg.end || 0) - Number(seg.start || 0)) / totalDur) * 100)
          return (
            <button
              key={i}
              type="button"
              onClick={() => onSeek?.(seg.start)}
              title={`${seg.range_label} · ${seg.status.toUpperCase()} · r=${Number(seg.avg_correlation || 0).toFixed(2)}\n${seg.label}`}
              className={`h-full transition-colors border-r border-navy-950/60 last:border-r-0 ${segColor(seg.status)} ${onSeek ? 'cursor-pointer' : 'cursor-default'}`}
              style={{ width: `${widthPct}%` }}
              aria-label={`Segment ${seg.range_label} ${seg.status}`}
            />
          )
        })}
      </div>

      <div className="flex justify-between text-[10px] font-mono text-slate-400">
        <span>00:00</span>
        <span>{formatDuration(totalDur / 2)}</span>
        <span>{formatDuration(totalDur)}</span>
      </div>
    </div>
  )
}
