import React from 'react'
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Activity, AlertTriangle, AudioLines, Info } from 'lucide-react'
import { formatScore } from '../utils/helpers'

export default function AudioWaveform({ audioAnalysis }) {
  if (!audioAnalysis || !audioAnalysis.available) {
    return (
      <div className="glass-panel p-6 text-center">
        <AudioLines className="w-8 h-8 text-slate-400 mx-auto mb-2" />
        <p className="text-sm font-medium text-slate-300">Audio Analysis: NOT AVAILABLE</p>
        <p className="text-xs text-slate-400 mt-1">
          {audioAnalysis?.reason || 'No audio track was extracted from this video.'}
        </p>
      </div>
    )
  }

  const metrics = audioAnalysis.metrics || {}
  const waveform = audioAnalysis.timeline?.waveform || []
  const energy = audioAnalysis.timeline?.energy || []
  const anomalies = audioAnalysis.anomalies || []

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="glass-subtle p-3.5">
          <div className="text-[10px] font-mono uppercase text-slate-400">Signal Score</div>
          <div className="text-lg font-display font-bold text-cyan-300 mt-1">
            {formatScore(audioAnalysis.score)}
          </div>
        </div>
        <div className="glass-subtle p-3.5">
          <div className="text-[10px] font-mono uppercase text-slate-400">Active Speech</div>
          <div className="text-lg font-display font-bold text-slate-300 mt-1">
            {metrics.active_speech_ratio !== undefined ? `${(metrics.active_speech_ratio * 100).toFixed(0)}%` : 'N/A'}
          </div>
        </div>
        <div className="glass-subtle p-3.5">
          <div className="text-[10px] font-mono uppercase text-slate-400">Est. SNR</div>
          <div className="text-lg font-display font-bold text-emerald-300 mt-1">
            {metrics.snr_estimate_db !== undefined ? `${metrics.snr_estimate_db} dB` : 'N/A'}
          </div>
        </div>
        <div className="glass-subtle p-3.5">
          <div className="text-[10px] font-mono uppercase text-slate-400">Spectral Centroid</div>
          <div className="text-lg font-display font-bold text-slate-300 mt-1">
            {metrics.spectral_centroid_mean_hz !== undefined ? `${Math.round(metrics.spectral_centroid_mean_hz)} Hz` : 'N/A'}
          </div>
        </div>
      </div>

      {(metrics.pitch_f0_mean_hz !== undefined || metrics.mfcc_std_mean !== undefined || metrics.spectral_flux_mean !== undefined) && (
        <div className="grid grid-cols-3 gap-3">
          <div className="glass-subtle p-3">
            <div className="text-[10px] font-mono uppercase text-slate-400">Pitch F0 (Mean / σ)</div>
            <div className="text-sm font-mono font-semibold text-slate-100 mt-1">
              {metrics.pitch_f0_mean_hz !== null && metrics.pitch_f0_mean_hz !== undefined
                ? `${metrics.pitch_f0_mean_hz} / ${metrics.pitch_f0_std_hz} Hz`
                : 'N/A'}
            </div>
          </div>
          <div className="glass-subtle p-3">
            <div className="text-[10px] font-mono uppercase text-slate-400">MFCC Variance</div>
            <div className="text-sm font-mono font-semibold text-cyan-300 mt-1">
              {metrics.mfcc_std_mean !== undefined ? metrics.mfcc_std_mean : 'N/A'}
            </div>
          </div>
          <div className="glass-subtle p-3">
            <div className="text-[10px] font-mono uppercase text-slate-400">Spectral Flux</div>
            <div className="text-sm font-mono font-semibold text-slate-100 mt-1">
              {metrics.spectral_flux_mean !== undefined ? metrics.spectral_flux_mean : 'N/A'}
            </div>
          </div>
        </div>
      )}

      {/* Audio Waveform */}
      <div className="glass-panel p-5">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <AudioLines className="w-4 h-4 text-cyan-400" />
            <h4 className="font-display font-semibold text-white text-sm">Audio Waveform (Normalized Amplitude)</h4>
          </div>
          <span className="text-[11px] font-mono text-slate-400">{audioAnalysis.sample_rate || 16000} Hz mono</span>
        </div>
        <div className="h-44 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={waveform}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey="t" stroke="#a78bfa" fontSize={11} tickFormatter={(v) => `${v}s`} />
              <YAxis stroke="#a78bfa" fontSize={11} domain={[-1, 1]} />
              <Tooltip
                contentStyle={{ backgroundColor: '#0b1224', border: '1px solid rgba(34,211,238,0.35)', borderRadius: 10, fontSize: 12 }}
                labelFormatter={(v) => `Time: ${v}s`}
              />
              <Line type="monotone" dataKey="amp" stroke="#22d3ee" dot={false} strokeWidth={1.4} name="Amplitude" />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* RMS & Speech Activity Timeline */}
      <div className="glass-panel p-5">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-slate-400" />
            <h4 className="font-display font-semibold text-white text-sm">RMS Energy & Speech Activity Timeline</h4>
          </div>
          <span className="text-[11px] font-mono text-slate-400">
            {metrics.silence_interval_count ?? 0} silence interval(s) • {metrics.abrupt_transitions_count ?? 0} jump(s)
          </span>
        </div>
        <div className="h-48 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={energy}>
              <defs>
                <linearGradient id="rmsGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#22d3ee" stopOpacity={0.32} />
                  <stop offset="95%" stopColor="#22d3ee" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="vadGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10b981" stopOpacity={0.22} />
                  <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey="t" stroke="#a78bfa" fontSize={11} tickFormatter={(v) => `${v}s`} />
              <YAxis stroke="#a78bfa" fontSize={11} domain={[0, 1]} />
              <Tooltip
                contentStyle={{ backgroundColor: '#0b1224', border: '1px solid rgba(34,211,238,0.35)', borderRadius: 10, fontSize: 12 }}
                labelFormatter={(v) => `Time: ${v}s`}
              />
              <Area type="stepAfter" dataKey="speech_active" stroke="#6f9e83" fill="url(#vadGrad)" strokeWidth={1.2} name="Speech Activity" />
              <Area type="monotone" dataKey="rms" stroke="#22d3ee" fill="url(#rmsGrad)" strokeWidth={1.8} name="RMS Energy" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Spectrogram */}
      {audioAnalysis.spectrogram_base64 && (
        <div className="glass-panel p-5">
          <h4 className="font-display font-semibold text-white text-sm mb-3">Log-Magnitude Spectrogram (Librosa STFT)</h4>
          <div className="rounded-xl overflow-hidden border border-slate-800/80 bg-navy-950">
            <img
              src={`data:image/png;base64,${audioAnalysis.spectrogram_base64}`}
              alt="Audio spectrogram"
              className="w-full h-auto block"
            />
          </div>
        </div>
      )}

      {/* Summary & Anomalies */}
      <div className="glass-panel p-5 space-y-3">
        <p className="text-sm text-slate-300 leading-relaxed">{audioAnalysis.summary}</p>
        {anomalies.length > 0 ? (
          <div className="space-y-2 pt-1">
            <div className="text-xs font-mono uppercase text-amber-300 flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5" />
              Detected Audio Indicators ({anomalies.length})
            </div>
            {anomalies.map((a, i) => (
              <div key={i} className="glass-subtle p-3 border-amber-400/25 text-xs text-slate-300">
                {a.description}
              </div>
            ))}
          </div>
        ) : (
          <div className="text-xs text-emerald-300/90">No major signal-level anomalies triggered.</div>
        )}
        <div className="flex items-start gap-2 text-xs text-slate-400 pt-2 border-t border-slate-800/80">
          <Info className="w-4 h-4 shrink-0 text-cyan-400 mt-0.5" />
          <span>{audioAnalysis.limitation || 'Waveform and spectral features alone cannot prove synthetic speech.'}</span>
        </div>
      </div>
    </div>
  )
}
