import React, { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  AlertTriangle,
  Camera,
  Eye,
  FileSearch,
  HelpCircle,
  Loader2,
  ShieldCheck,
  Upload,
} from 'lucide-react'
import AnalysisCard from '../components/AnalysisCard'
import CasePreviewModal from '../components/CasePreviewModal'
import ReportButton from '../components/ReportButton'
import { getHistory } from '../services/api'
import { formatDateTime, formatScore, getClassificationMeta } from '../utils/helpers'

export default function Dashboard() {
  const navigate = useNavigate()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [previewId, setPreviewId] = useState(null)

  useEffect(() => {
    let active = true
    setLoading(true)
    getHistory()
      .then((res) => {
        if (active) setData(res)
      })
      .catch((err) => {
        if (active) setError(err.message || 'Could not load dashboard metrics.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [])

  const stats = data?.stats || {
    total_analyzed: 0,
    likely_authentic: 0,
    suspicious: 0,
    inconclusive: 0,
    daily_trend: [],
  }
  const recent = (data?.analyses || []).slice(0, 6)

  const distribution = [
    { name: 'Likely Authentic', value: stats.likely_authentic, color: '#10b981' },
    { name: 'Suspicious', value: stats.suspicious, color: '#f43f5e' },
    { name: 'Inconclusive', value: stats.inconclusive, color: '#22d3ee' },
  ].filter((d) => d.value > 0)

  const avgBars = [
    { metric: 'Lip-Sync', score: stats.avg_lip_sync_score ?? 0, has: stats.avg_lip_sync_score !== null && stats.avg_lip_sync_score !== undefined },
    { metric: 'A/V Sync', score: stats.avg_av_sync_score ?? 0, has: stats.avg_av_sync_score !== null && stats.avg_av_sync_score !== undefined },
    { metric: 'Audio', score: stats.avg_audio_score ?? 0, has: stats.avg_audio_score !== null && stats.avg_audio_score !== undefined },
    { metric: 'Visual', score: stats.avg_visual_score ?? 0, has: stats.avg_visual_score !== null && stats.avg_visual_score !== undefined },
  ]

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-display font-semibold text-white">Forensic Dashboard</h1>
          <p className="text-sm text-slate-400 mt-1">
            Live overview aggregated directly from stored SQLite detection records.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <Link to="/analyze" className="btn-primary">
            <Upload className="w-4 h-4" />
            Quick Upload
          </Link>
          <Link to="/live" className="btn-secondary">
            <Camera className="w-4 h-4" />
            Live Webcam Detection
          </Link>
        </div>
      </div>

      {loading ? (
        <div className="glass-panel p-14 flex items-center justify-center gap-3 text-slate-300">
          <Loader2 className="w-5 h-5 animate-spin text-cyan-400" />
          Loading stored analysis statistics...
        </div>
      ) : error ? (
        <div className="glass-panel p-6 border-rose-400/35 text-rose-300 text-sm">
          {error} — Make sure the FastAPI backend is running on port 8000.
        </div>
      ) : (
        <>
          {/* KPI Cards (actual DB counts only) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <AnalysisCard
              title="Total Analyzed"
              value={stats.total_analyzed}
              subtitle="Stored screening records"
              icon={FileSearch}
              accent="cyan"
            />
            <AnalysisCard
              title="Likely Authentic"
              value={stats.likely_authentic}
              subtitle="Consistent screening cues"
              icon={ShieldCheck}
              accent="emerald"
            />
            <AnalysisCard
              title="Suspicious"
              value={stats.suspicious}
              subtitle="Flagged inconsistencies"
              icon={AlertTriangle}
              accent="rose"
            />
            <AnalysisCard
              title="Inconclusive"
              value={stats.inconclusive}
              subtitle="Borderline / limited data"
              icon={HelpCircle}
              accent="amber"
            />
          </div>

          {/* Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="glass-panel p-5">
              <h3 className="font-display font-semibold text-white text-sm mb-1">
                Classification Distribution
              </h3>
              <p className="text-xs text-slate-400 mb-4">Breakdown of stored analyses</p>

              {distribution.length === 0 ? (
                <div className="h-56 flex flex-col items-center justify-center text-center text-sm text-slate-400">
                  <p>No analyses recorded yet.</p>
                  <Link to="/analyze" className="text-cyan-300 text-xs mt-2 hover:underline">
                    Upload your first video to generate statistics →
                  </Link>
                </div>
              ) : (
                <div className="h-56 flex items-center">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={distribution}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={55}
                        outerRadius={82}
                        paddingAngle={4}
                      >
                        {distribution.map((entry, idx) => (
                          <Cell key={idx} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{ backgroundColor: '#0b1224', border: '1px solid rgba(34,211,238,0.35)', borderRadius: 10, fontSize: 12 }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="space-y-2.5 pr-4 shrink-0 text-xs">
                    {distribution.map((d) => (
                      <div key={d.name} className="flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: d.color }} />
                        <span className="text-slate-300">{d.name}</span>
                        <span className="font-mono text-white font-semibold ml-auto">{d.value}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="glass-panel p-5">
              <h3 className="font-display font-semibold text-white text-sm mb-1">
                Average Module Scores
              </h3>
              <p className="text-xs text-slate-400 mb-4">Mean calculated scores across available analyses</p>

              {stats.total_analyzed === 0 ? (
                <div className="h-56 flex items-center justify-center text-sm text-slate-400">
                  No computed module scores yet.
                </div>
              ) : (
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={avgBars}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                      <XAxis dataKey="metric" stroke="#a78bfa" fontSize={12} />
                      <YAxis stroke="#a78bfa" fontSize={11} domain={[0, 100]} />
                      <Tooltip
                        contentStyle={{ backgroundColor: '#0b1224', border: '1px solid rgba(34,211,238,0.35)', borderRadius: 10, fontSize: 12 }}
                        formatter={(v, _n, p) => (p.payload.has ? `${Number(v).toFixed(1)}%` : 'NOT AVAILABLE')}
                      />
                      <Bar dataKey="score" radius={[6, 6, 0, 0]} fill="#22d3ee">
                        {avgBars.map((b, i) => (
                          <Cell key={i} fill={b.has ? ['#22d3ee', '#a78bfa', '#a78bfa', '#10b981'][i] : '#334155'} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>

          {/* Recent Analysis History */}
          <div className="glass-panel p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display font-semibold text-white">Recent Analysis History</h3>
              <Link to="/history" className="text-xs text-cyan-300 hover:underline">
                View All History →
              </Link>
            </div>

            {recent.length === 0 ? (
              <div className="text-center py-10 text-sm text-slate-400">
                No previous analyses found in SQLite database. Start by uploading a video.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-800/80 text-[11px] font-mono uppercase text-slate-400">
                      <th className="py-2.5 pr-4">File</th>
                      <th className="py-2.5 pr-4">Date</th>
                      <th className="py-2.5 pr-4">Assessment</th>
                      <th className="py-2.5 pr-4">Lip-Sync</th>
                      <th className="py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {recent.map((row) => {
                      const cls = getClassificationMeta(row.overall_classification)
                      return (
                        <tr
                          key={row.id}
                          onClick={() => setPreviewId(row.id)}
                          className="cursor-pointer hover:bg-navy-950/75 transition"
                        >
                          <td className="py-3 pr-4 font-medium text-white max-w-[220px] truncate">{row.filename}</td>
                          <td className="py-3 pr-4 text-xs text-slate-400 whitespace-nowrap">{formatDateTime(row.created_at)}</td>
                          <td className="py-3 pr-4">
                            <span className={`cyber-badge text-[10px] ${cls.border} ${cls.bg} ${cls.color}`}>
                              {cls.shortLabel}
                            </span>
                          </td>
                          <td className="py-3 pr-4 font-mono text-xs text-cyan-300">
                            {formatScore(row.lip_sync_score)}
                          </td>
                          <td className="py-3 text-right">
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={(e) => { e.stopPropagation(); setPreviewId(row.id) }}
                                className="btn-ghost text-xs py-1.5 px-2.5"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                Inspect
                              </button>
                              <ReportButton analysisId={row.id} filename={row.filename} variant="secondary" className="py-1.5 px-3 text-xs" />
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      <CasePreviewModal analysisId={previewId} onClose={() => setPreviewId(null)} />
    </div>
  )
}
