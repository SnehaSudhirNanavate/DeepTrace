import React, { useState } from 'react'
import {
  AlertTriangle,
  AudioLines,
  Eye,
  ScanFace,
  ShieldAlert,
  ShieldCheck,
  Waves,
} from 'lucide-react'
import AnalysisCard from './AnalysisCard'
import AudioWaveform from './AudioWaveform'
import LipSyncGraph from './LipSyncGraph'
import ReportButton from './ReportButton'
import { formatDateTime, formatDuration, formatScore, getClassificationMeta } from '../utils/helpers'

export default function ResultCard({ result, onSeekVideo }) {
  const [activeTab, setActiveTab] = useState('lipsync')

  if (!result) return null

  const meta = result.metadata || {}
  const face = result.face_analysis || {}
  const audio = result.audio_analysis || {}
  const lipsync = result.lipsync_analysis || {}
  const visual = result.visual_analysis || {}
  const cls = getClassificationMeta(result.overall_classification)

  const tabs = [
    { id: 'lipsync', label: 'Lip-Sync & A/V', icon: Waves },
    { id: 'face', label: 'Facial Landmarks', icon: ScanFace },
    { id: 'audio', label: 'Audio Analysis', icon: AudioLines },
    { id: 'visual', label: 'Visual Analysis', icon: Eye },
  ]

  return (
    <div className="space-y-6">
      {/* Overall Forensic Assessment Banner */}
      <div className={`glass-panel p-6 border ${cls.border}`}>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className={`cyber-badge ${cls.border} ${cls.bg} ${cls.color}`}>
                {result.overall_classification === 'LIKELY AUTHENTIC' ? (
                  <ShieldCheck className="w-3.5 h-3.5" />
                ) : (
                  <ShieldAlert className="w-3.5 h-3.5" />
                )}
                {cls.label}
              </span>
              <span className="text-xs font-mono text-bone-300">
                ID: {result.id?.slice(0, 8)} • {formatDateTime(result.created_at)}
              </span>
            </div>
            <h3 className="text-xl sm:text-2xl font-display font-semibold text-slate-900">
              {result.filename}
            </h3>
            <p className="text-sm text-bone-200 max-w-3xl leading-relaxed">
              {result.overall_summary}
            </p>
          </div>

          <div className="shrink-0">
            <ReportButton analysisId={result.id} filename={result.filename} />
          </div>
        </div>

        <div className="mt-4 pt-3 border-t border-slate-200 flex flex-wrap gap-x-6 gap-y-1 text-xs font-mono text-bone-300">
          <span>Duration: <strong className="text-bone-100">{formatDuration(meta.duration)}</strong></span>
          <span>Resolution: <strong className="text-bone-100">{meta.resolution || 'N/A'}</strong></span>
          <span>FPS: <strong className="text-bone-100">{meta.fps || 'N/A'}</strong></span>
          <span>Audio: <strong className="text-bone-100">{meta.audio_codec || (audio.available ? 'Present' : 'None')}</strong></span>
          <span>Sampled Frames: <strong className="text-bone-100">{meta.sampled_frame_count || face.total_frames_analyzed || 'N/A'}</strong></span>
        </div>
      </div>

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
          subtitle={audio.available ? `${audio.metrics?.abrupt_transitions_count ?? 0} abrupt transition(s)` : 'No audio track'}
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
      <div className="flex flex-wrap gap-2 border-b border-brass-400/15 pb-3">
        {tabs.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setActiveTab(id)}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition ${
              activeTab === id
                ? 'bg-teal-50 text-brass-300 border border-brass-400/40 shadow-glow-cyan'
                : 'text-bone-300 hover:text-slate-900 hover:bg-slate-100 border border-transparent'
            }`}
          >
            <Icon className="w-4 h-4" />
            {label}
          </button>
        ))}
      </div>

      {activeTab === 'lipsync' && <LipSyncGraph lipsync={lipsync} onSeek={onSeekVideo} />}

      {activeTab === 'audio' && <AudioWaveform audioAnalysis={audio} />}

      {activeTab === 'face' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="glass-subtle p-3.5">
              <div className="text-[10px] font-mono uppercase text-bone-300">Face Detected</div>
              <div className="text-lg font-display font-bold text-brass-300 mt-1">
                {face.face_detected ? 'YES' : 'NO'}
              </div>
            </div>
            <div className="glass-subtle p-3.5">
              <div className="text-[10px] font-mono uppercase text-bone-300">Max Faces</div>
              <div className="text-lg font-display font-bold text-bone-200 mt-1">
                {face.max_faces_detected ?? 0}
              </div>
            </div>
            <div className="glass-subtle p-3.5">
              <div className="text-[10px] font-mono uppercase text-bone-300">Mean MAR</div>
              <div className="text-lg font-display font-bold text-bone-200 mt-1">
                {face.mouth_metrics?.mar_mean ?? 'N/A'}
              </div>
            </div>
            <div className="glass-subtle p-3.5">
              <div className="text-[10px] font-mono uppercase text-bone-300">Est. Blinks</div>
              <div className="text-lg font-display font-bold text-sage-300 mt-1">
                {face.eye_metrics?.estimated_blinks ?? 'N/A'}
              </div>
            </div>
          </div>

          <div className="glass-panel p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="font-display font-semibold text-slate-900 text-sm">
                Facial Landmark & Mouth Movement Summary
              </h4>
              <span className="cyber-badge border-teal-200 bg-navy-950 text-brass-300">
                {face.method || 'N/A'}
              </span>
            </div>
            <div className="grid sm:grid-cols-2 gap-3 text-xs text-bone-200">
              <div className="glass-subtle p-3 space-y-1">
                <div className="text-bone-300 font-mono text-[10px] uppercase">Mouth Aspect Ratio (MAR)</div>
                <div>Min: <strong>{face.mouth_metrics?.mar_min ?? 'N/A'}</strong> • Max: <strong>{face.mouth_metrics?.mar_max ?? 'N/A'}</strong></div>
                <div>Std Dev: <strong>{face.mouth_metrics?.mar_std ?? 'N/A'}</strong> • Range: <strong>{face.mouth_metrics?.mar_dynamic_range ?? 'N/A'}</strong></div>
              </div>
              <div className="glass-subtle p-3 space-y-1">
                <div className="text-bone-300 font-mono text-[10px] uppercase">Detection Failures</div>
                <div>Frames without face: <strong>{face.frames_without_face ?? 0}</strong></div>
                <div className="truncate">
                  Timestamps: {face.failed_timestamps?.length ? face.failed_timestamps.slice(0, 8).map((t) => `${t}s`).join(', ') : 'None'}
                </div>
              </div>
            </div>
            <p className="text-xs text-amber-800 pt-1">{face.limitation}</p>
          </div>

          {visual.keyframes?.length > 0 && (
            <div className="glass-panel p-5">
              <h4 className="font-display font-semibold text-slate-900 text-sm mb-3">
                Annotated Facial Landmark Keyframes
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {visual.keyframes.map((kf, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => onSeekVideo?.(kf.timestamp)}
                    className="group text-left rounded-xl overflow-hidden border border-slate-200 bg-navy-950 hover:border-brass-400/60 transition"
                  >
                    <img
                      src={`data:image/jpeg;base64,${kf.image_base64}`}
                      alt={`Keyframe at ${kf.timestamp}s`}
                      className="w-full h-auto block group-hover:scale-[1.02] transition-transform"
                    />
                    <div className="p-2.5 flex items-center justify-between text-[11px] font-mono">
                      <span className="text-brass-300">{kf.timestamp.toFixed(2)}s • {kf.label}</span>
                      <span className="text-bone-300">MAR: {kf.mar ?? 'N/A'}</span>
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
            <h4 className="font-display font-semibold text-slate-900 text-sm">Visual Consistency Assessment</h4>
            <p className="text-sm text-bone-200 leading-relaxed">{visual.summary}</p>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-1">
              <div className="glass-subtle p-3">
                <div className="text-[10px] font-mono uppercase text-bone-300">Scene Cuts</div>
                <div className="text-lg font-display font-bold text-brass-300 mt-1">{visual.metrics?.scene_cut_count ?? 0}</div>
              </div>
              <div className="glass-subtle p-3">
                <div className="text-[10px] font-mono uppercase text-bone-300">Landmark Spikes</div>
                <div className="text-lg font-display font-bold text-bone-200 mt-1">{visual.metrics?.jitter_spike_count ?? 0}</div>
              </div>
              <div className="glass-subtle p-3">
                <div className="text-[10px] font-mono uppercase text-bone-300">Mean Frame Diff</div>
                <div className="text-lg font-display font-bold text-bone-200 mt-1">{visual.metrics?.mean_frame_diff ?? 'N/A'}</div>
              </div>
              <div className="glass-subtle p-3">
                <div className="text-[10px] font-mono uppercase text-bone-300">Sharpness Ratio</div>
                <div className="text-lg font-display font-bold text-sage-300 mt-1">{visual.metrics?.mean_face_bg_sharpness_ratio ?? 'N/A'}</div>
              </div>
            </div>

            {visual.anomalies?.length > 0 && (
              <div className="space-y-2 pt-2">
                {visual.anomalies.map((a, idx) => (
                  <div key={idx} className="glass-subtle p-3 border-amber-200 flex items-start gap-2.5 text-xs text-bone-200">
                    <AlertTriangle className="w-4 h-4 text-amber-800 shrink-0 mt-0.5" />
                    <span>{a.description}</span>
                  </div>
                ))}
              </div>
            )}

            <p className="text-xs text-bone-300 pt-2 border-t border-slate-200">{visual.limitation}</p>
          </div>

          {visual.keyframes?.length > 0 && (
            <div className="glass-panel p-5">
              <h4 className="font-display font-semibold text-slate-900 text-sm mb-3">Selected Video Frames</h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {visual.keyframes.map((kf, i) => (
                  <div key={i} className="rounded-xl overflow-hidden border border-slate-200 bg-navy-950">
                    <img
                      src={`data:image/jpeg;base64,${kf.image_base64}`}
                      alt={`Visual frame ${kf.timestamp}s`}
                      className="w-full h-auto block"
                    />
                    <div className="p-2.5 flex items-center justify-between text-[11px] font-mono text-bone-200">
                      <span className="text-brass-300">{kf.timestamp.toFixed(2)}s</span>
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
      <div className="glass-subtle p-4 border-red-200 text-xs text-bone-200 flex items-start gap-2.5">
        <ShieldAlert className="w-4 h-4 text-rust-300 shrink-0 mt-0.5" />
        <span>
          <strong className="text-rust-300">Forensic Screening Disclaimer:</strong>{' '}
          {result.disclaimer || 'Automated multimedia forensic screening indicators are not definitive proof of authenticity or manipulation.'}
        </span>
      </div>
    </div>
  )
}
