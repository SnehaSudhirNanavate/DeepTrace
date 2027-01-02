import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ExternalLink, Loader2, ShieldAlert, ShieldCheck } from 'lucide-react'
import Modal from './Modal'
import ReportButton from './ReportButton'
import { getAnalysisById } from '../services/api'
import { formatDateTime, formatDuration, formatScore, getClassificationMeta } from '../utils/helpers'

export default function CasePreviewModal({ analysisId, onClose }) {
  const navigate = useNavigate()
  const [record, setRecord] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!analysisId) {
      setRecord(null)
      return
    }
    let active = true
    setLoading(true)
    setError('')
    getAnalysisById(analysisId)
      .then((res) => {
        if (active) setRecord(res)
      })
      .catch((err) => {
        if (active) setError(err.message || 'Could not load case details.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [analysisId])

  const cls = getClassificationMeta(record?.overall_classification)
  const lipsync = record?.lipsync_analysis || {}
  const audio = record?.audio_analysis || {}
  const visual = record?.visual_analysis || {}
  const face = record?.face_analysis || {}
  const susp = lipsync.suspicious_segments || []
  const transcript = record?.transcript_entries || []

  return (
    <Modal
      open={!!analysisId}
      onClose={onClose}
      title={record?.filename || 'Case Inspection'}
      subtitle={record ? `${(record.analysis_type || 'video').toUpperCase()} · ${formatDateTime(record.created_at)}` : 'Loading record...'}
      maxWidth="max-w-3xl"
      footer={
        <>
          <button type="button" onClick={onClose} className="btn-secondary py-2 px-4 text-xs">
            Close
          </button>
          {record && record.analysis_type !== 'live' && (
            <button
              type="button"
              onClick={() => {
                onClose?.()
                navigate(`/analyze?id=${record.id}`)
              }}
              className="btn-secondary py-2 px-4 text-xs"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Open Full Analysis
            </button>
          )}
          {record && (
            <ReportButton analysisId={record.id} filename={record.filename} className="py-2 px-4 text-xs" />
          )}
        </>
      }
    >
      {loading ? (
        <div className="py-12 flex items-center justify-center gap-2.5 text-sm text-bone-300">
          <Loader2 className="w-4 h-4 animate-spin text-brass-400" />
          Loading stored analysis...
        </div>
      ) : error ? (
        <div className="p-4 rounded-lg border border-red-300 bg-red-50 text-sm text-rust-300">
          {error}
        </div>
      ) : record ? (
        <>
          <div className={`rounded-lg border p-4 ${cls.border} ${cls.bg}`}>
            <div className={`inline-flex items-center gap-1.5 text-xs font-mono font-semibold ${cls.color}`}>
              {record.overall_classification === 'LIKELY AUTHENTIC' ? (
                <ShieldCheck className="w-4 h-4" />
              ) : (
                <ShieldAlert className="w-4 h-4" />
              )}
              {cls.label}
            </div>
            <p className="text-xs text-bone-100 mt-2 leading-relaxed">
              {record.overall_summary}
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="glass-subtle p-3">
              <div className="text-[10px] font-mono uppercase text-bone-400">Lip-Sync</div>
              <div className="text-base font-display font-semibold text-brass-300 mt-0.5">
                {formatScore(lipsync.lip_sync_score)}
              </div>
            </div>
            <div className="glass-subtle p-3">
              <div className="text-[10px] font-mono uppercase text-bone-400">Audio Signal</div>
              <div className="text-base font-display font-semibold text-bone-100 mt-0.5">
                {formatScore(audio.score)}
              </div>
            </div>
            <div className="glass-subtle p-3">
              <div className="text-[10px] font-mono uppercase text-bone-400">Face Coverage</div>
              <div className="text-base font-display font-semibold text-bone-100 mt-0.5">
                {formatScore(face.face_detection_rate)}
              </div>
            </div>
            <div className="glass-subtle p-3">
              <div className="text-[10px] font-mono uppercase text-bone-400">Duration</div>
              <div className="text-base font-display font-semibold text-bone-100 mt-0.5">
                {formatDuration(record.metadata?.duration)}
              </div>
            </div>
          </div>

          {susp.length > 0 && (
            <div className="space-y-2">
              <div className="text-[11px] font-mono uppercase text-rust-300">
                Suspicious Intervals ({susp.length})
              </div>
              <div className="space-y-1.5">
                {susp.map((s, i) => (
                  <div key={i} className="glass-subtle p-2.5 flex items-center justify-between text-xs">
                    <span className="font-mono text-brass-300">{s.range_label}</span>
                    <span className="text-bone-200">{s.label}</span>
                    <span className="font-mono text-bone-400">r={Number(s.avg_correlation || 0).toFixed(2)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {transcript.length > 0 && (
            <div className="space-y-2">
              <div className="text-[11px] font-mono uppercase text-brass-300">
                Captured Speech Transcript ({record.style_stats?.wordCount || 0} words · ~{record.style_stats?.estimatedTokens || 0} tokens)
              </div>
              <div className="glass-subtle p-3 max-h-48 overflow-y-auto space-y-1.5 text-xs">
                {transcript.map((e, i) => (
                  <p key={i} className="text-bone-100">
                    <span className="font-mono text-bone-400 mr-2">[{e.time}]</span>
                    {e.text}
                  </p>
                ))}
              </div>
            </div>
          )}

          {visual.keyframes?.length > 0 && (
            <div className="space-y-2">
              <div className="text-[11px] font-mono uppercase text-bone-300">Annotated Keyframes</div>
              <div className="grid grid-cols-3 gap-2">
                {visual.keyframes.slice(0, 3).map((kf, i) => (
                  <div key={i} className="rounded-lg overflow-hidden border border-slate-200 bg-navy-950">
                    <img src={`data:image/jpeg;base64,${kf.image_base64}`} alt={`kf-${i}`} className="w-full h-auto block" />
                    <div className="px-2 py-1 text-[10px] font-mono text-bone-300 flex justify-between">
                      <span>{kf.timestamp}s</span>
                      <span className="text-brass-300">{kf.label}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      ) : null}
    </Modal>
  )
}
