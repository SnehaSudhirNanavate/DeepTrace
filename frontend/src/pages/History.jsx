import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ExternalLink, Eye, Loader2, Search, Trash2 } from 'lucide-react'
import CasePreviewModal from '../components/CasePreviewModal'
import ReportButton from '../components/ReportButton'
import { deleteAnalysis, getHistory } from '../services/api'
import { formatDateTime, formatScore, getClassificationMeta } from '../utils/helpers'

export default function History() {
  const navigate = useNavigate()
  const [analyses, setAnalyses] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [deletingId, setDeletingId] = useState(null)
  const [previewId, setPreviewId] = useState(null)

  const load = () => {
    setLoading(true)
    setError('')
    getHistory()
      .then((res) => setAnalyses(res.analyses || []))
      .catch((err) => setError(err.message || 'Failed to load history.'))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    load()
  }, [])

  const handleDelete = async (e, id) => {
    e.stopPropagation()
    if (!window.confirm('Delete this forensic analysis record from SQLite?')) return
    setDeletingId(id)
    try {
      await deleteAnalysis(id)
      setAnalyses((prev) => prev.filter((item) => item.id !== id))
    } catch (err) {
      setError(err.message || 'Delete failed.')
    } finally {
      setDeletingId(null)
    }
  }

  const filtered = analyses.filter((item) => {
    const q = query.trim().toLowerCase()
    if (!q) return true
    return (
      (item.filename || '').toLowerCase().includes(q) ||
      (item.overall_classification || '').toLowerCase().includes(q)
    )
  })

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-display font-semibold text-white">Detection History</h1>
          <p className="text-sm text-slate-400 mt-1">
            Browse, inspect, export PDF reports, or remove previous SQLite analysis records.
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search filename or result..."
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-navy-900 border border-slate-800/80 text-sm text-white placeholder-slate-400 focus:outline-none focus:border-cyan-400/60"
          />
        </div>
      </div>

      {error && (
        <div className="glass-subtle p-4 border-rose-400/35 text-rose-300 text-xs">{error}</div>
      )}

      <div className="glass-panel p-5">
        {loading ? (
          <div className="py-12 flex items-center justify-center gap-3 text-slate-300">
            <Loader2 className="w-5 h-5 animate-spin text-cyan-400" />
            Loading history...
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-400">
            {analyses.length === 0
              ? 'No detection records stored yet. Run a video or audio analysis first.'
              : 'No records match your search query.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-800/80 text-[11px] font-mono uppercase text-slate-400">
                  <th className="py-3 pr-4">Video / Audio Filename</th>
                  <th className="py-3 pr-4">Analysis Date</th>
                  <th className="py-3 pr-4">Overall Result</th>
                  <th className="py-3 pr-4">Lip-Sync</th>
                  <th className="py-3 pr-4">A/V Sync</th>
                  <th className="py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {filtered.map((row) => {
                  const cls = getClassificationMeta(row.overall_classification)
                  return (
                    <tr
                      key={row.id}
                      onClick={() => setPreviewId(row.id)}
                      className="cursor-pointer hover:bg-navy-950/75 transition"
                    >
                      <td className="py-3.5 pr-4 font-medium text-white max-w-[230px] truncate" title={row.filename}>
                        {row.filename}
                      </td>
                      <td className="py-3.5 pr-4 text-xs text-slate-400 whitespace-nowrap">
                        {formatDateTime(row.created_at)}
                      </td>
                      <td className="py-3.5 pr-4">
                        <span className={`cyber-badge text-[10px] ${cls.border} ${cls.bg} ${cls.color}`}>
                          {cls.shortLabel}
                        </span>
                      </td>
                      <td className="py-3.5 pr-4 font-mono text-xs text-cyan-300">
                        {formatScore(row.lip_sync_score)}
                      </td>
                      <td className="py-3.5 pr-4 font-mono text-xs text-slate-300">
                        {formatScore(row.av_sync_score)}
                      </td>
                      <td className="py-3.5 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); setPreviewId(row.id) }}
                            className="btn-ghost text-xs py-1.5 px-2.5"
                            title="Quick inspect in modal"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            Inspect
                          </button>
                          {row.analysis_type !== 'live' && (
                            <button
                              onClick={(e) => { e.stopPropagation(); navigate(`/analyze?id=${row.id}`) }}
                              className="btn-ghost text-xs py-1.5 px-2.5"
                              title="Open full result"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              Open
                            </button>
                          )}
                          <ReportButton
                            analysisId={row.id}
                            filename={row.filename}
                            variant="secondary"
                            className="py-1.5 px-2.5 text-xs"
                          />
                          <button
                            onClick={(e) => handleDelete(e, row.id)}
                            disabled={deletingId === row.id}
                            className="p-2 rounded-lg text-rose-400 hover:bg-rose-500/10 transition"
                            title="Delete record"
                          >
                            {deletingId === row.id ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              <Trash2 className="w-4 h-4" />
                            )}
                          </button>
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

      <CasePreviewModal analysisId={previewId} onClose={() => setPreviewId(null)} />
    </div>
  )
}
