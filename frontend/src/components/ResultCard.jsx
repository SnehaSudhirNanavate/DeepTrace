import React, { useState } from 'react'
import {
  AlertTriangle,
  AudioLines,
  Check,
  Copy,
  Eye,
  Film,
  Fingerprint,
  HelpCircle,
  ScanFace,
  ShieldAlert,
  ShieldCheck,
  Waves,
} from 'lucide-react'
import AnalysisCard from './AnalysisCard'
import AudioWaveform from './AudioWaveform'
import DetectorMatrix from './DetectorMatrix'
import ForensicTimeline from './ForensicTimeline'
import LipSyncGraph from './LipSyncGraph'
import ReportButton from './ReportButton'
import RiskGauge from './RiskGauge'
import { formatDateTime, formatDuration, formatScore, getClassificationMeta } from '../utils/helpers'

export default function ResultCard({ result, onSeekVideo }) {
  const [activeTab, setActiveTab] = useState('lipsync')
  const [copiedHash, setCopiedHash] = useState(false)

  if (!result) return null

  const meta = result.metadata || {}
  const face = result.face_analysis || {}
  const audio = result.audio_analysis || {}
  const lipsync = result.lipsync_analysis || {}
  const visual = result.visual_analysis || {}
  const cls = getClassificationMeta(result.overall_classification)

  // Separate per-modality verdicts (with fallback for older SQLite records)
  const mv = result.media_verdicts || {
    video: visual.available
      ? {
          label: visual.score >= 70 ? 'LIKELY REAL' : visual.score < 58 ? 'LIKELY FAKE / SUSPICIOUS' : 'INCONCLUSIVE',
          status: visual.score >= 70 ? 'real' : visual.score < 58 ? 'fake' : 'inconclusive',
          score: visual.score,
          reason: visual.summary || 'Derived from frame stability and face tracking.',
        }
      : { label: 'NOT AVAILABLE', status: 'unavailable', score: null, reason: 'No visual analysis data.' },
    audio: audio.available
      ? {
          label: audio.score >= 70 ? 'LIKELY REAL' : audio.score < 58 ? 'LIKELY FAKE / SUSPICIOUS' : 'INCONCLUSIVE',
          status: audio.score >= 70 ? 'real' : audio.score < 58 ? 'fake' : 'inconclusive',
          score: audio.score,
          reason: audio.summary || 'Derived from acoustic signal metrics.',
        }
      : { label: 'NO AUDIO', status: 'unavailable', score: null, reason: audio.reason || 'No audio stream detected.' },
    lipsync: lipsync.available && lipsync.lip_sync_score !== null && lipsync.lip_sync_score !== undefined
      ? {
          label: lipsync.lip_sync_score >= 68 && !(lipsync.suspicious_segments?.length)
            ? 'ALIGNED (LIKELY REAL)'
            : lipsync.lip_sync_score < 52 || (lipsync.suspicious_segments?.length || 0) >= 2
            ? 'MISMATCH DETECTED'
            : 'INCONCLUSIVE',
          status: lipsync.lip_sync_score >= 68 && !(lipsync.suspicious_segments?.length)
            ? 'real'
            : lipsync.lip_sync_score < 52 || (lipsync.suspicious_segments?.length || 0) >= 2
            ? 'fake'
            : 'inconclusive',
          score: lipsync.lip_sync_score,
          reason: lipsync.explanation || 'Derived from mouth-to-speech correlation.',
        }
      : { label: 'NOT AVAILABLE', status: 'unavailable', score: null, reason: lipsync.reason || 'Insufficient overlapping face/speech data.' },
  }

  const verdictStyle = (status) => {
    if (status === 'real') return { card: 'border-emerald-400/30 bg-emerald-500/10', badge: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300', Icon: ShieldCheck }
    if (status === 'fake') return { card: 'border-rose-400/35 bg-rose-500/10', badge: 'border-rose-400/45 bg-rose-500/15 text-rose-300', Icon: ShieldAlert }
    if (status === 'inconclusive') return { card: 'border-amber-400/30 bg-amber-500/10', badge: 'border-amber-400/40 bg-amber-500/15 text-amber-300', Icon: HelpCircle }
    return { card: 'border-slate-700/60 bg-navy-950/60', badge: 'border-slate-600/50 bg-slate-800/70 text-slate-400', Icon: HelpCircle }
  }

  const verdictCards = [
    { key: 'video', title: 'Video Verdict', Icon: Film, data: mv.video },
    { key: 'audio', title: 'Audio Verdict', Icon: AudioLines, data: mv.audio },
    { key: 'lipsync', title: 'Lip-Sync Check', Icon: Waves, data: mv.lipsync },
  ]

  const copySha = async () => {
    if (!meta.file_sha256) return
    try {
      await navigator.clipboard.writeText(meta.file_sha256)
      setCopiedHash(true)
      setTimeout(() => setCopiedHash(false), 1800)
    } catch {
      // ignore
    }
  }

  const keyframeBorder = (kf) => {
    if (kf.status === 'sync_mismatch') return 'border-rose-400/65 shadow-[0_0_16px_-4px_rgba(244,63,94,0.45)]'
    if (kf.status === 'jitter') return 'border-amber-400/60'
    if (kf.status === 'no_face') return 'border-purple-400/55'
    return 'border-cyan-400/20 hover:border-cyan-400/55'
  }

  const tabs = [
    { id: 'lipsync', label: 'Lip-Sync & A/V', icon: Waves },
    { id: 'detectors', label: 'Detector Matrix', icon: ShieldCheck },
    { id: 'face', label: 'Facial Landmarks', icon: ScanFace },
    { id: 'audio', label: 'Audio Analysis', icon: AudioLines },
    { id: 'visual', label: 'Visual Analysis', icon: Eye },
  ]

  return (
    <div className="space-y-6">
      {/* Overall Forensic Assessment Banner with Deepware-style Radial Gauge */}
      <div className={`glass-panel p-6 border ${cls.border}`}>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5 min-w-0">
            <RiskGauge
              score={result.composite_indicator ?? lipsync.lip_sync_score ?? visual.score ?? null}
              classification={result.overall_classification}
            />
            <div className="space-y-2 min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className={`cyber-badge ${cls.border} ${cls.bg} ${cls.color}`}>
                  {result.overall_classification === 'LIKELY AUTHENTIC' ? (
                    <ShieldCheck className="w-3.5 h-3.5" />
                  ) : (
                    <ShieldAlert className="w-3.5 h-3.5" />
                  )}
                  {cls.label}
                </span>
                <span className="text-xs font-mono text-slate-400">
                  ID: {result.id?.slice(0, 8)} · {formatDateTime(result.created_at)}
                </span>
              </div>
              <h3 className="text-xl sm:text-2xl font-display font-bold text-white truncate">
                {result.filename}
              </h3>
              <p className="text-sm text-slate-300 max-w-3xl leading-relaxed">
                {result.overall_summary}
              </p>
            </div>
          </div>

          <div className="shrink-0">
            <ReportButton analysisId={result.id} filename={result.filename} />
          </div>
        </div>

        {/* Metadata + Chain-of-Custody SHA-256 Digest */}
        <div className="mt-5 pt-3.5 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-3 text-xs font-mono text-slate-400">
          <div className="flex flex-wrap gap-x-5 gap-y-1">
            <span>Duration: <strong className="text-slate-100">{formatDuration(meta.duration)}</strong></span>
            <span>Resolution: <strong className="text-slate-100">{meta.resolution || 'N/A'}</strong></span>
            <span>FPS: <strong className="text-slate-100">{meta.fps || 'N/A'}</strong></span>
            <span>Audio: <strong className="text-slate-100">{meta.audio_codec || (audio.available ? 'Present' : 'None')}</strong></span>
            <span>Frames: <strong className="text-slate-100">{meta.sampled_frame_count || face.total_frames_analyzed || 'N/A'}</strong></span>
          </div>

          {meta.file_sha256 && (
            <button
              type="button"
              onClick={copySha}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-navy-950/90 border border-cyan-400/20 text-[10px] font-mono text-cyan-300 hover:border-cyan-400/50 transition"
              title="Copy SHA-256 file integrity hash"
            >
              <Fingerprint className="w-3.5 h-3.5" />
              <span>SHA-256: {meta.file_sha256.slice(0, 14)}…</span>
              {copiedHash ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3 text-slate-400" />}
            </button>
          )}
        </div>
      </div>

      {/* Separate Video / Audio / Lip-Sync Verdicts */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {verdictCards.map(({ key, title, Icon: ModIcon, data }) => {
          const st = verdictStyle(data?.status)
          const StatusIcon = st.Icon
          return (
            <div key={key} className={`glass-panel p-4 border space-y-2.5 ${st.card}`}>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                  <ModIcon className="w-4 h-4 text-cyan-300" strokeWidth={1.75} />
                  {title}
                </span>
                {data?.score !== null && data?.score !== undefined && (
                  <span className="text-xs font-mono font-semibold text-white">
                    {Number(data.score).toFixed(1)}%
                  </span>
                )}
              </div>
              <div className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-mono font-semibold border ${st.badge}`}>
                <StatusIcon className="w-3.5 h-3.5" strokeWidth={2} />
                {data?.label || 'INCONCLUSIVE'}
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">{data?.reason}</p>
            </div>
          )
        })}
      </div>

      {/* Sensity-style Interactive Forensic Scrubber Timeline */}
      {lipsync.segments?.length > 0 && (
        <ForensicTimeline
          segments={lipsync.segments}
          duration={meta.duration}
          onSeek={onSeekVideo}
        />
      )}

      {/* Individual Metric Score Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
        <AnalysisCard
          title="Face Detection"
          value={formatScore(face.face_detection_rate)}
          subtitle={face.available ? `${face.frames_with_face}/${face.total_frames_analyzed} frames` : 'Not available'}
          score={face.available ? face.face_detection_rate : null}
          icon={ScanFace}
          accent="cyan"
        />
        <AnalysisCard
          title="Lip-Sync Consistency"
          value={formatScore(lipsync.lip_sync_score)}
          subtitle={lipsync.lip_sync_score !== null && lipsync.lip_sync_score !== undefined ? `Global r=${lipsync.global_correlation?.toFixed(2) ?? 'N/A'}` : 'Not available'}
          score={lipsync.lip_sync_score ?? null}
          icon={Waves}
          accent="blue"
        />
        <AnalysisCard
          title="A/V Synchronization"
          value={formatScore(lipsync.av_sync_score)}
          subtitle={lipsync.best_lag_seconds !== null && lipsync.best_lag_seconds !== undefined ? `Best lag ${lipsync.best_lag_seconds >= 0 ? '+' : ''}${lipsync.best_lag_seconds}s` : 'Not available'}
          score={lipsync.av_sync_score ?? null}
          icon={ShieldCheck}
          accent="purple"
        />
        <AnalysisCard
          title="Audio Analysis"
          value={formatScore(audio.score)}
          subtitle={audio.available ? `${audio.metrics?.abrupt_transitions_count ?? 0} abrupt jump(s)` : 'No audio track'}
          score={audio.score ?? null}
          icon={AudioLines}
          accent="emerald"
        />
        <AnalysisCard
          title="Visual Analysis"
          value={formatScore(visual.score)}
          subtitle={visual.available ? `${visual.anomalies?.length ?? 0} indicator note(s)` : 'Not available'}
          score={visual.score ?? null}
          icon={Eye}
          accent="amber"
        />
      </div>

      {/* Detailed Module Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-cyan-400/15 pb-3">
        {tabs.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setActiveTab(id)}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition ${
              activeTab === id
                ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/40 shadow-glow-cyan'
                : 'text-slate-400 hover:text-white hover:bg-navy-850/80 border border-transparent'
            }`}
          >
            <Icon className="w-4 h-4" />
            {label}
          </button>
        ))}
      </div>

      {activeTab === 'lipsync' && <LipSyncGraph lipsync={lipsync} onSeek={onSeekVideo} />}

      {activeTab === 'detectors' && <DetectorMatrix detectors={result.detectors || []} />}

      {activeTab === 'audio' && <AudioWaveform audioAnalysis={audio} />}

      {activeTab === 'face' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="glass-subtle p-3.5">
              <div className="text-[10px] font-mono uppercase text-slate-400">Face Detected</div>
              <div className="text-lg font-display font-bold text-cyan-300 mt-1">
                {face.face_detected ? 'YES' : 'NO'}
              </div>
            </div>
            <div className="glass-subtle p-3.5">
              <div className="text-[10px] font-mono uppercase text-slate-400">Max Faces</div>
              <div className="text-lg font-display font-bold text-purple-300 mt-1">
                {face.max_faces_detected ?? 0}
              </div>
            </div>
            <div className="glass-subtle p-3.5">
              <div className="text-[10px] font-mono uppercase text-slate-400">Mean MAR</div>
              <div className="text-lg font-display font-bold text-blue-300 mt-1">
                {face.mouth_metrics?.mar_mean ?? 'N/A'}
              </div>
            </div>
            <div className="glass-subtle p-3.5">
              <div className="text-[10px] font-mono uppercase text-slate-400">Est. Blinks</div>
              <div className="text-lg font-display font-bold text-emerald-300 mt-1">
                {face.eye_metrics?.estimated_blinks ?? 'N/A'}
              </div>
            </div>
          </div>

          <div className="glass-panel p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="font-display font-semibold text-white text-sm">
                Facial Landmark & Mouth Movement Summary
              </h4>
              <span className="cyber-badge border-cyan-400/25 bg-navy-950 text-cyan-300">
                {face.method || 'N/A'}
              </span>
            </div>
            <div className="grid sm:grid-cols-2 gap-3 text-xs text-slate-300">
              <div className="glass-subtle p-3 space-y-1">
                <div className="text-slate-400 font-mono text-[10px] uppercase">Mouth Aspect Ratio (MAR)</div>
                <div>Min: <strong>{face.mouth_metrics?.mar_min ?? 'N/A'}</strong> · Max: <strong>{face.mouth_metrics?.mar_max ?? 'N/A'}</strong></div>
                <div>Std Dev: <strong>{face.mouth_metrics?.mar_std ?? 'N/A'}</strong> · Range: <strong>{face.mouth_metrics?.mar_dynamic_range ?? 'N/A'}</strong></div>
              </div>
              <div className="glass-subtle p-3 space-y-1">
                <div className="text-slate-400 font-mono text-[10px] uppercase">Detection Failures</div>
                <div>Frames without face: <strong>{face.frames_without_face ?? 0}</strong></div>
                <div className="truncate">
                  Timestamps: {face.failed_timestamps?.length ? face.failed_timestamps.slice(0, 8).map((t) => `${t}s`).join(', ') : 'None'}
                </div>
              </div>
            </div>
            <p className="text-xs text-amber-200/85 pt-1">{face.limitation}</p>
          </div>

          {visual.keyframes?.length > 0 && (
            <div className="glass-panel p-5">
              <h4 className="font-display font-semibold text-white text-sm mb-3">
                Annotated Facial Landmark Keyframes (Flagged Frames Highlighted)
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {visual.keyframes.map((kf, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => onSeekVideo?.(kf.timestamp)}
                    className={`group text-left rounded-xl overflow-hidden border bg-navy-950 transition ${keyframeBorder(kf)}`}
                  >
                    <div className="relative">
                      <img
                        src={`data:image/jpeg;base64,${kf.image_base64}`}
                        alt={`Keyframe at ${kf.timestamp}s`}
                        className="w-full h-auto block group-hover:scale-[1.02] transition-transform"
                      />
                      {kf.flagged && (
                        <span className="absolute top-2 right-2 cyber-badge text-[9px] border-rose-400/50 bg-rose-950/90 text-rose-200">
                          FLAGGED
                        </span>
                      )}
                    </div>
                    <div className="p-2.5 space-y-1">
                      <div className="flex items-center justify-between text-[11px] font-mono">
                        <span className="text-cyan-300">{kf.timestamp.toFixed(2)}s · {kf.label}</span>
                        <span className="text-slate-400">MAR: {kf.mar ?? 'N/A'}</span>
                      </div>
                      {kf.flag_reason && (
                        <p className="text-[10px] text-slate-400 truncate" title={kf.flag_reason}>
                          {kf.flag_reason}
                        </p>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === 'visual' && (
        <div className="space-y-5">
          <div className="glass-panel p-5 space-y-3">
            <h4 className="font-display font-semibold text-white text-sm">Visual Consistency Assessment</h4>
            <p className="text-sm text-slate-300 leading-relaxed">{visual.summary}</p>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-1">
              <div className="glass-subtle p-3">
                <div className="text-[10px] font-mono uppercase text-slate-400">Scene Cuts</div>
                <div className="text-lg font-display font-bold text-cyan-300 mt-1">{visual.metrics?.scene_cut_count ?? 0}</div>
              </div>
              <div className="glass-subtle p-3">
                <div className="text-[10px] font-mono uppercase text-slate-400">Landmark Spikes</div>
                <div className="text-lg font-display font-bold text-purple-300 mt-1">{visual.metrics?.jitter_spike_count ?? 0}</div>
              </div>
              <div className="glass-subtle p-3">
                <div className="text-[10px] font-mono uppercase text-slate-400">Mean Frame Diff</div>
                <div className="text-lg font-display font-bold text-blue-300 mt-1">{visual.metrics?.mean_frame_diff ?? 'N/A'}</div>
              </div>
              <div className="glass-subtle p-3">
                <div className="text-[10px] font-mono uppercase text-slate-400">Sharpness Ratio</div>
                <div className="text-lg font-display font-bold text-emerald-300 mt-1">{visual.metrics?.mean_face_bg_sharpness_ratio ?? 'N/A'}</div>
              </div>
            </div>

            {visual.anomalies?.length > 0 && (
              <div className="space-y-2 pt-2">
                {visual.anomalies.map((a, idx) => (
                  <div key={idx} className="glass-subtle p-3 border-amber-400/20 flex items-start gap-2.5 text-xs text-slate-300">
                    <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                    <span>{a.description}</span>
                  </div>
                ))}
              </div>
            )}

            <p className="text-xs text-slate-400 pt-2 border-t border-slate-800">{visual.limitation}</p>
          </div>

          {visual.keyframes?.length > 0 && (
            <div className="glass-panel p-5">
              <h4 className="font-display font-semibold text-white text-sm mb-3">Selected Video Frames</h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {visual.keyframes.map((kf, i) => (
                  <div key={i} className={`rounded-xl overflow-hidden border bg-navy-950 ${keyframeBorder(kf)}`}>
                    <img
                      src={`data:image/jpeg;base64,${kf.image_base64}`}
                      alt={`Visual frame ${kf.timestamp}s`}
                      className="w-full h-auto block"
                    />
                    <div className="p-2.5 flex items-center justify-between text-[11px] font-mono text-slate-300">
                      <span className="text-cyan-300">{kf.timestamp.toFixed(2)}s · {kf.label}</span>
                      <span>Δframe: {kf.frame_diff}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Disclaimer Footer */}
      <div className="glass-subtle p-4 border-rose-400/25 text-xs text-slate-300 flex items-start gap-2.5">
        <ShieldAlert className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
        <span>
          <strong className="text-rose-200">Forensic Screening Disclaimer:</strong>{' '}
          {result.disclaimer || 'Automated multimedia forensic screening indicators are not definitive proof of authenticity or manipulation.'}
        </span>
      </div>
    </div>
  )
}
