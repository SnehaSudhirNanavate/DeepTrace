import React, { useEffect, useRef, useState } from 'react'
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  AlertCircle,
  AudioWaveform,
  Camera,
  CameraOff,
  Check,
  Copy,
  Crosshair,
  MessageSquareText,
  Mic,
  MicOff,
  ScanFace,
  ShieldAlert,
  ShieldCheck,
  Square,
  Trash2,
  Type,
  Video,
} from 'lucide-react'
import { formatScore } from '../utils/helpers'

export default function WebcamView({ webcam }) {
  const {
    videoRef,
    overlayCanvasRef,
    isRunning,
    cameraStatus,
    micStatus,
    errorMessage,
    detectionMode,
    faceDetected,
    faceCount,
    marValue,
    mouthActive,
    audioLevel,
    speechActive,
    syncStatus,
    syncScore,
    correlation,
    timeline,
    transcriptEntries,
    interimTranscript,
    transcriptStatus,
    transcriptError,
    voiceMetrics,
    voiceStats,
    styleStats,
    liveScreening,
    clearTranscript,
    startDetection,
    stopDetection,
  } = webcam

  const [copied, setCopied] = useState(false)
  const [transcriptView, setTranscriptView] = useState('sentences') // sentences | tokens
  const transcriptEndRef = useRef(null)

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [transcriptEntries, interimTranscript])

  const fullText = [
    ...transcriptEntries.map((e) => `[${e.time}] ${e.text}`),
    ...(interimTranscript ? [interimTranscript] : []),
  ].join('\n')

  const handleCopy = async () => {
    if (!fullText) return
    try {
      await navigator.clipboard.writeText(fullText)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      // ignore clipboard errors
    }
  }

  const verdictBadge = () => {
    const v = liveScreening?.verdict || 'INCONCLUSIVE'
    if (v === 'LIKELY AUTHENTIC') {
      return {
        cls: 'border-emerald-400/35 bg-emerald-500/10 text-emerald-300',
        Icon: ShieldCheck,
        text: 'LIKELY AUTHENTIC',
      }
    }
    if (v.includes('SUSPICIOUS')) {
      return {
        cls: 'border-rose-400/35 bg-rose-500/10 text-rose-300',
        Icon: ShieldAlert,
        text: 'SUSPICIOUS / POTENTIAL ANOMALY',
      }
    }
    return {
      cls: 'border-cyan-400/35 bg-cyan-500/15 text-cyan-300',
      Icon: AlertCircle,
      text: 'INCONCLUSIVE',
    }
  }

  const badge = verdictBadge()
  const BadgeIcon = badge.Icon

  const tokenRoleStyle = (role) => {
    if (role === 'filler') return 'border-emerald-400/35 bg-emerald-500/10 text-emerald-300'
    if (role === 'formal') return 'border-rose-400/35 bg-rose-500/10 text-rose-300'
    if (role === 'number') return 'border-cyan-400/35 bg-cyan-500/15 text-cyan-300'
    return 'border-slate-800/80 bg-navy-950 text-slate-100'
  }

  return (
    <div className="space-y-5">
      {/* Integrated Live Screening Verdict Strip */}
      <div className="glass-panel p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className={`cyber-badge ${badge.cls}`}>
              <BadgeIcon className="w-3.5 h-3.5" strokeWidth={1.75} />
              {badge.text}
            </span>
            {liveScreening?.compositeScore !== null && liveScreening?.compositeScore !== undefined && (
              <span className="text-xs font-mono text-slate-400">
                Composite indicator: <strong className="text-slate-100">{liveScreening.compositeScore}%</strong>
              </span>
            )}
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            {(liveScreening?.reasons || []).join(' ')}
          </p>
        </div>

        <div className="grid grid-cols-3 gap-2.5 shrink-0">
          <div className="glass-subtle px-3 py-2 text-center min-w-[92px]">
            <div className="text-[9px] font-mono uppercase text-slate-400">Lip-Sync</div>
            <div className="text-sm font-display font-semibold text-cyan-300 mt-0.5">
              {syncScore !== null ? `${syncScore}%` : '—'}
            </div>
          </div>
          <div className="glass-subtle px-3 py-2 text-center min-w-[92px]">
            <div className="text-[9px] font-mono uppercase text-slate-400">Voice Signal</div>
            <div className="text-sm font-display font-semibold text-slate-100 mt-0.5">
              {voiceStats?.score !== null ? `${voiceStats.score}%` : '—'}
            </div>
          </div>
          <div className="glass-subtle px-3 py-2 text-center min-w-[92px]">
            <div className="text-[9px] font-mono uppercase text-slate-400">Text Style</div>
            <div className="text-sm font-display font-semibold text-slate-100 mt-0.5">
              {styleStats?.styleScore !== null ? `${styleStats.styleScore}%` : '—'}
            </div>
          </div>
        </div>
      </div>

      {/* Row 1: Camera Feed (left) + Live Speech-to-Text & Token Panel (right) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Live Camera Feed */}
        <div className="xl:col-span-7 glass-panel p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Video className="w-4 h-4 text-cyan-400" strokeWidth={1.75} />
              <h3 className="font-display font-semibold text-slate-100">Live Camera & Landmark Feed</h3>
            </div>
            <div className="flex items-center gap-2 text-[11px] font-mono">
              <span className={`cyber-badge ${cameraStatus === 'active' ? 'border-emerald-400/35 bg-emerald-500/10 text-emerald-300' : 'border-slate-700/70 bg-navy-850/80 text-slate-400'}`}>
                {cameraStatus === 'active' ? <Camera className="w-3 h-3" /> : <CameraOff className="w-3 h-3" />}
                CAM: {cameraStatus.toUpperCase()}
              </span>
              <span className={`cyber-badge ${micStatus === 'active' ? 'border-emerald-400/35 bg-emerald-500/10 text-emerald-300' : 'border-slate-700/70 bg-navy-850/80 text-slate-400'}`}>
                {micStatus === 'active' ? <Mic className="w-3 h-3" /> : <MicOff className="w-3 h-3" />}
                MIC: {micStatus.toUpperCase()}
              </span>
            </div>
          </div>

          <div className="relative rounded-xl overflow-hidden bg-navy-950 border border-slate-800/80 aspect-video flex items-center justify-center">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="w-full h-full object-cover"
            />
            <canvas
              ref={overlayCanvasRef}
              className="absolute inset-0 w-full h-full pointer-events-none"
            />
            {!isRunning && (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-6 bg-navy-950/75">
                <div className="w-14 h-14 rounded-xl bg-navy-850 border border-slate-800/80 flex items-center justify-center mb-4">
                  <ScanFace className="w-7 h-7 text-cyan-400" strokeWidth={1.75} />
                </div>
                <p className="font-display font-semibold text-slate-100 text-base">Camera Standby</p>
                <p className="text-xs text-slate-400 max-w-sm mt-1">
                  Start live detection to monitor MediaPipe mouth landmarks, voice FFT dynamics, live speech-to-text, and token/phrasing indicators.
                </p>
              </div>
            )}
            {isRunning && (
              <div className="absolute top-3 left-3 flex items-center gap-2 bg-navy-950/90 backdrop-blur-md border border-rose-400/35 rounded-md px-2.5 py-1 text-[10px] font-mono text-rose-300">
                <span className="w-1.5 h-1.5 rounded-full bg-rose-400 animate-pulse" />
                LIVE
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs font-mono text-slate-400">
              Mode: <strong className="text-cyan-300">{detectionMode === 'local_motion_fallback' ? 'Local Motion Fallback (API offline)' : detectionMode}</strong>
            </span>
            <div className="flex items-center gap-3">
              {!isRunning ? (
                <button onClick={startDetection} className="btn-primary py-2.5 px-5">
                  <Camera className="w-4 h-4" strokeWidth={1.75} />
                  START LIVE DETECTION
                </button>
              ) : (
                <button
                  onClick={stopDetection}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg font-medium text-sm bg-red-600 hover:bg-red-700 text-white border border-rose-400/35 transition"
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                  STOP DETECTION
                </button>
              )}
            </div>
          </div>

          {errorMessage && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-lg border border-rose-400/35 bg-rose-500/10 text-rose-300 text-xs">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-400 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}
        </div>

        {/* Live Speech Transcript + Tokens Panel (beside webcam) */}
        <div className="xl:col-span-5 glass-panel p-5 flex flex-col min-h-[390px] max-h-[560px]">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-800/80">
            <div className="flex items-center gap-2">
              <MessageSquareText className="w-4 h-4 text-cyan-400" strokeWidth={1.75} />
              <h3 className="font-display font-semibold text-slate-100 text-sm">Live Transcript & Tokens</h3>
            </div>
            <div className="flex items-center gap-1.5">
              <div className="inline-flex rounded-md p-0.5 bg-navy-950 border border-slate-800/80 text-[10px] font-mono">
                <button
                  type="button"
                  onClick={() => setTranscriptView('sentences')}
                  className={`px-2 py-0.5 rounded transition ${transcriptView === 'sentences' ? 'bg-navy-800 text-cyan-300' : 'text-slate-400 hover:text-slate-100'}`}
                >
                  Text
                </button>
                <button
                  type="button"
                  onClick={() => setTranscriptView('tokens')}
                  className={`px-2 py-0.5 rounded transition ${transcriptView === 'tokens' ? 'bg-navy-800 text-cyan-300' : 'text-slate-400 hover:text-slate-100'}`}
                >
                  Tokens
                </button>
              </div>
              <button
                type="button"
                onClick={handleCopy}
                disabled={!fullText}
                className="p-1.5 rounded-md text-slate-400 hover:text-slate-100 hover:bg-navy-850/80 disabled:opacity-35 transition"
                title="Copy transcript"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={clearTranscript}
                disabled={!transcriptEntries.length && !interimTranscript}
                className="p-1.5 rounded-md text-slate-400 hover:text-rose-300 hover:bg-rose-500/10 disabled:opacity-35 transition"
                title="Clear transcript"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Live Token / Word / Sentence Counters */}
          <div className="grid grid-cols-4 gap-2 py-2.5 border-b border-slate-800/80 text-center">
            <div>
              <div className="text-[9px] font-mono uppercase text-slate-400">Words</div>
              <div className="text-xs font-mono font-semibold text-slate-100">{styleStats.wordCount}</div>
            </div>
            <div>
              <div className="text-[9px] font-mono uppercase text-slate-400">Est. Tokens</div>
              <div className="text-xs font-mono font-semibold text-cyan-300">{styleStats.estimatedTokens}</div>
            </div>
            <div>
              <div className="text-[9px] font-mono uppercase text-slate-400">Sentences</div>
              <div className="text-xs font-mono font-semibold text-slate-100">{styleStats.sentenceCount}</div>
            </div>
            <div>
              <div className="text-[9px] font-mono uppercase text-slate-400">WPM</div>
              <div className="text-xs font-mono font-semibold text-slate-100">{styleStats.wpm ?? '—'}</div>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto mt-3 pr-1 space-y-2.5 text-sm leading-relaxed">
            {transcriptEntries.length === 0 && !interimTranscript ? (
              <div className="h-full flex flex-col items-center justify-center text-center px-4 py-10 text-slate-400">
                <Mic className="w-6 h-6 mb-2 opacity-60" strokeWidth={1.6} />
                <p className="text-xs">
                  {isRunning
                    ? 'Speak into your microphone — text, estimated tokens, and phrasing cues appear live.'
                    : 'Start live detection to inspect spoken words, sentences, and estimated tokens in real time.'}
                </p>
              </div>
            ) : transcriptView === 'sentences' ? (
              <>
                {transcriptEntries.map((entry) => (
                  <div key={entry.id} className="glass-subtle p-3 space-y-1">
                    <div className="text-[10px] font-mono text-cyan-400">{entry.time}</div>
                    <p className="text-[13px] text-slate-100">{entry.text}</p>
                  </div>
                ))}
                {interimTranscript && (
                  <div className="rounded-lg border border-dashed border-cyan-400/35 bg-cyan-500/10 p-3">
                    <p className="text-[13px] italic text-slate-400">{interimTranscript}</p>
                  </div>
                )}
              </>
            ) : (
              <div className="space-y-3">
                <div className="flex flex-wrap gap-1.5">
                  {styleStats.recentTokens.map((tok) => (
                    <span
                      key={tok.id}
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded border text-[11px] font-mono ${tokenRoleStyle(tok.role)}`}
                      title={`Role: ${tok.role} · ~${tok.estTokens} token(s)`}
                    >
                      <span>{tok.text}</span>
                      {tok.estTokens > 1 && (
                        <span className="text-[9px] text-slate-400">×{tok.estTokens}</span>
                      )}
                    </span>
                  ))}
                </div>
                <div className="flex flex-wrap gap-x-3 gap-y-1 text-[10px] font-mono text-slate-400 pt-1">
                  <span className="text-emerald-300">■ filler/spontaneous</span>
                  <span className="text-rose-300">■ formal/scripted</span>
                  <span className="text-cyan-300">■ number</span>
                  <span className="text-slate-400">■ word</span>
                </div>
              </div>
            )}
            <div ref={transcriptEndRef} />
          </div>

          {transcriptError && (
            <div className="mt-2.5 p-2 rounded-lg border border-rose-400/35 bg-rose-500/10 text-[11px] text-rose-300">
              {transcriptError}
            </div>
          )}

          <div className="mt-2.5 pt-2.5 border-t border-slate-800/80 flex items-center justify-between text-[10px] font-mono text-slate-400">
            <span>Status: <strong className="text-slate-300">{transcriptStatus.toUpperCase()}</strong></span>
            <span>Web Speech API (en-US)</span>
          </div>
        </div>
      </div>

      {/* Row 2: Three Forensic Signal Cards (Lip-Sync, Voice FFT, Phrasing Heuristics) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="glass-panel p-4 space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-100">
            <Crosshair className="w-4 h-4 text-cyan-400" strokeWidth={1.75} />
            Lip-Sync & Face Tracking
          </div>
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-400">Face</span>
            <span className={`font-mono ${faceDetected ? 'text-emerald-300' : 'text-slate-400'}`}>
              {faceDetected ? `DETECTED (${faceCount})` : 'NO FACE'}
            </span>
          </div>
          <div className="space-y-1">
            <div className="flex justify-between text-[11px] font-mono text-slate-400">
              <span>MAR: {marValue.toFixed(3)}</span>
              <span>{mouthActive ? 'MOUTH ACTIVE' : 'IDLE'}</span>
            </div>
            <div className="h-1.5 rounded-full bg-navy-800 overflow-hidden">
              <div className="h-full bg-cyan-400 transition-all duration-150" style={{ width: `${Math.min(100, marValue * 220)}%` }} />
            </div>
          </div>
          <p className="text-[11px] text-slate-400">
            {syncScore !== null ? `Sync ${formatScore(syncScore)} (r=${correlation?.toFixed(2)})` : syncStatus}
          </p>
        </div>

        <div className="glass-panel p-4 space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-100">
            <AudioWaveform className="w-4 h-4 text-cyan-400" strokeWidth={1.75} />
            Acoustic Voice Dynamics
          </div>
          <div className="grid grid-cols-2 gap-2 text-[11px] font-mono">
            <div className="glass-subtle px-2.5 py-1.5">
              <span className="text-slate-400 block text-[9px]">CENTROID</span>
              <span className="text-slate-100">{voiceMetrics.centroidHz} Hz</span>
            </div>
            <div className="glass-subtle px-2.5 py-1.5">
              <span className="text-slate-400 block text-[9px]">FLATNESS</span>
              <span className="text-slate-100">{voiceMetrics.flatness.toFixed(3)}</span>
            </div>
            <div className="glass-subtle px-2.5 py-1.5">
              <span className="text-slate-400 block text-[9px]">PITCH σ</span>
              <span className="text-slate-100">{voiceStats.centroidStdHz !== null ? `${voiceStats.centroidStdHz} Hz` : '—'}</span>
            </div>
            <div className="glass-subtle px-2.5 py-1.5">
              <span className="text-slate-400 block text-[9px]">ENERGY CV</span>
              <span className="text-slate-100">{voiceStats.rmsCv !== null ? voiceStats.rmsCv : '—'}</span>
            </div>
          </div>
          <p className="text-[11px] text-slate-400">
            {voiceStats.label} {speechActive ? '· SPEECH' : ''}
          </p>
        </div>

        <div className="glass-panel p-4 space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-100">
            <Type className="w-4 h-4 text-cyan-400" strokeWidth={1.75} />
            Linguistic Phrasing Cues
          </div>
          <div className="grid grid-cols-2 gap-2 text-[11px] font-mono">
            <div className="glass-subtle px-2.5 py-1.5">
              <span className="text-slate-400 block text-[9px]">VARIETY (TTR)</span>
              <span className="text-slate-100">{styleStats.wordCount ? `${Math.round(styleStats.lexicalDiversity * 100)}%` : '—'}</span>
            </div>
            <div className="glass-subtle px-2.5 py-1.5">
              <span className="text-slate-400 block text-[9px]">BURSTINESS σ</span>
              <span className="text-slate-100">{styleStats.sentenceCount >= 2 ? styleStats.burstiness : '—'}</span>
            </div>
            <div className="glass-subtle px-2.5 py-1.5">
              <span className="text-slate-400 block text-[9px]">FILLERS</span>
              <span className="text-emerald-300">{styleStats.fillerCount}</span>
            </div>
            <div className="glass-subtle px-2.5 py-1.5">
              <span className="text-slate-400 block text-[9px]">SCRIPTED HITS</span>
              <span className={styleStats.formalPhraseHits.length ? 'text-rose-300' : 'text-slate-100'}>
                {styleStats.formalPhraseHits.length}
              </span>
            </div>
          </div>
          <p className="text-[11px] text-slate-400">{styleStats.styleLabel}</p>
        </div>
      </div>

      {/* Row 3: Live Rolling Graph */}
      <div className="glass-panel p-5">
        <div className="flex items-center justify-between mb-3">
          <h4 className="font-display font-semibold text-slate-100 text-sm">
            Rolling Synchronization Timeline (Mouth Activity vs. Microphone Energy)
          </h4>
          <span className="text-[11px] font-mono text-slate-400">~12s window</span>
        </div>
        <div className="h-52 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={timeline}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey="t" stroke="#a78bfa" fontSize={11} hide />
              <YAxis stroke="#a78bfa" fontSize={11} domain={[0, 1]} />
              <Tooltip
                contentStyle={{ backgroundColor: '#0b1224', border: '1px solid rgba(34,211,238,0.35)', borderRadius: 10, fontSize: 12 }}
              />
              <Line type="monotone" dataKey="mouth" stroke="#22d3ee" dot={false} isAnimationActive={false} strokeWidth={2.0} name="Mouth Movement" />
              <Line type="monotone" dataKey="audio" stroke="#a78bfa" dot={false} isAnimationActive={false} strokeWidth={1.8} name="Audio Activity" />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      <p className="text-[11px] text-slate-400 px-1 leading-relaxed">
        <strong className="text-slate-300">Note on Accuracy:</strong> Voice dynamics and linguistic/token heuristics are lightweight live screening indicators—not a pretrained neural AI-voice anti-spoofing classifier or LLM-text detector, and cannot definitively prove whether speech or text is fake or real.
      </p>
    </div>
  )
}
