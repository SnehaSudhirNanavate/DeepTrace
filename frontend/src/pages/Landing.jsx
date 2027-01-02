import React from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  AudioWaveform,
  Crosshair,
  FileBarChart2,
  Focus,
  Frame,
  Radio,
  ShieldCheck,
  SlidersHorizontal,
  Terminal,
  Upload,
} from 'lucide-react'
import Logo from '../components/Logo'

const capabilities = [
  {
    icon: Crosshair,
    title: 'Lip-Sync Correlation',
    desc: 'Cross-correlates MediaPipe Mouth Aspect Ratio (MAR) trajectories against Librosa RMS speech energy across 2-second sliding windows.',
  },
  {
    icon: Focus,
    title: 'Facial Landmark Tracking',
    desc: 'Extracts 478 facial mesh coordinates per frame to measure mouth opening dynamics, eye aspect ratio blinks, and tracking stability.',
  },
  {
    icon: AudioWaveform,
    title: 'Acoustic Signal Inspection',
    desc: 'Demuxes audio via FFmpeg and computes waveform envelopes, STFT spectrograms, SNR estimates, silence intervals, and energy jumps.',
  },
  {
    icon: Frame,
    title: 'Frame Consistency Checks',
    desc: 'Measures frame-to-frame luminance delta, facial landmark displacement spikes, and face-versus-background Laplacian sharpness contrast.',
  },
  {
    icon: Radio,
    title: 'Live Capture Monitoring',
    desc: 'Connects to browser MediaDevices and Web Audio APIs to evaluate rolling camera-to-microphone synchronization in real time.',
  },
  {
    icon: FileBarChart2,
    title: 'Case Reports (PDF)',
    desc: 'Generates structured ReportLab documents containing file metadata, module scores, timelines, annotated keyframes, and limitations.',
  },
]

const pipelineSteps = [
  {
    step: '01',
    title: 'Ingest & Demux',
    desc: 'Accepts MP4, MOV, AVI, or WebM. FFmpeg extracts a 16 kHz mono PCM stream while OpenCV samples timestamped frames.',
  },
  {
    step: '02',
    title: 'Feature Extraction',
    desc: 'MediaPipe computes scale-invariant mouth kinematics and eye metrics. Librosa derives RMS energy, spectral flatness, and speech activity.',
  },
  {
    step: '03',
    title: 'Temporal Alignment',
    desc: 'Resamples both streams onto a common 10 Hz grid and evaluates zero-lag correlation, ±1.0 s lag offsets, and window divergence.',
  },
  {
    step: '04',
    title: 'Review & Export',
    desc: 'Stores results locally in SQLite, highlights clickable suspicious timestamps on the player, and exports a downloadable PDF report.',
  },
]

export default function Landing() {
  return (
    <div className="min-h-screen flex flex-col">
      {/* Hero */}
      <section className="border-b border-slate-800/80 py-16 sm:py-24 px-4 sm:px-6">
        <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-6 space-y-6">
            <div className="inline-flex items-center gap-2 text-[11px] font-mono uppercase tracking-wider text-slate-300 border border-slate-800/80 bg-navy-900 rounded-md px-2.5 py-1">
              <Terminal className="w-3.5 h-3.5 text-cyan-400" strokeWidth={1.75} />
              Open-Source Forensic Screening Workbench
            </div>

            <h1 className="text-4xl sm:text-5xl font-display font-semibold tracking-tight text-white leading-[1.1]">
              Inspect audio-video integrity with <span className="text-gradient">multimodal precision.</span>
            </h1>

            <p className="text-[15px] sm:text-base text-slate-400 leading-relaxed max-w-lg">
              DeepTrace combines facial landmark kinematics, acoustic signal processing, and sliding-window lip-sync correlation to surface measurable inconsistencies in video evidence—without fabricated scores.
            </p>

            <div className="flex flex-wrap gap-3 pt-1">
              <Link to="/analyze" className="btn-primary py-2.5 px-5">
                <Upload className="w-4 h-4" strokeWidth={1.75} />
                Analyze a Video
                <ArrowRight className="w-4 h-4" strokeWidth={1.75} />
              </Link>
              <Link to="/live" className="btn-secondary py-2.5 px-5">
                <Radio className="w-4 h-4 text-cyan-400" strokeWidth={1.75} />
                Live Monitor
              </Link>
            </div>

            <div className="pt-3 flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" strokeWidth={1.75} />
                Deterministic signal metrics
              </span>
              <span className="inline-flex items-center gap-1.5">
                <SlidersHorizontal className="w-3.5 h-3.5 text-cyan-400" strokeWidth={1.75} />
                Local SQLite storage
              </span>
              <span className="inline-flex items-center gap-1.5">
                <FileBarChart2 className="w-3.5 h-3.5 text-slate-300" strokeWidth={1.75} />
                ReportLab PDF export
              </span>
            </div>
          </div>

          {/* Crisp inspection pipeline console card (schematic, not fake results) */}
          <div className="lg:col-span-6">
            <div className="glass-panel scan-overlay overflow-hidden border-cyan-400/25 shadow-glow-blue">
              <div className="flex items-center justify-between px-4 py-2.5 border-b border-slate-800/80 bg-navy-950/75 text-[11px] font-mono text-slate-400">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-500/60" />
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-500/60" />
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500/60" />
                  <span className="ml-2 text-slate-300">pipeline / inspection_spec.json</span>
                </div>
                <span className="text-cyan-400">10 Hz grid</span>
              </div>

              <div className="p-5 space-y-4">
                {/* Clean SVG schematic waveform + MAR overlay */}
                <div className="rounded-lg bg-navy-950 border border-slate-800/80 p-4">
                  <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-slate-400 mb-3">
                    <span>Signal Alignment Schematic</span>
                    <div className="flex items-center gap-3">
                      <span className="inline-flex items-center gap-1.5 text-slate-300">
                        <span className="w-2 h-0.5 bg-cyan-400 rounded-full" /> MAR
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-slate-300">
                        <span className="w-2 h-0.5 bg-slate-400 rounded-full" /> RMS
                      </span>
                    </div>
                  </div>
                  <svg viewBox="0 0 420 96" className="w-full h-24" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <line x1="0" y1="24" x2="420" y2="24" stroke="#1e293b" strokeDasharray="3 4" />
                    <line x1="0" y1="48" x2="420" y2="48" stroke="#1e293b" strokeDasharray="3 4" />
                    <line x1="0" y1="72" x2="420" y2="72" stroke="#1e293b" strokeDasharray="3 4" />
                    <rect x="218" y="8" width="76" height="80" rx="4" fill="#f43f5e" fillOpacity="0.1" stroke="#c45f55" strokeOpacity="0.35" strokeDasharray="3 3" />
                    <path
                      d="M0 72 C24 72 34 30 56 30 C78 30 88 68 112 68 C136 68 148 22 174 22 C196 22 206 70 226 70 C248 70 264 68 292 68 C316 68 326 28 352 28 C378 28 392 70 420 70"
                      stroke="#22d3ee"
                      strokeWidth="2"
                      strokeLinecap="round"
                    />
                    <path
                      d="M0 74 C22 74 36 36 58 36 C80 36 90 66 114 66 C138 66 150 28 176 28 C198 28 214 26 236 26 C260 26 274 28 294 64 C318 64 328 32 354 32 C380 32 394 72 420 72"
                      stroke="#a78bfa"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                    />
                  </svg>
                  <div className="flex justify-between text-[10px] font-mono text-slate-400 mt-1">
                    <span>t=0.0s</span>
                    <span className="text-rose-400">window divergence zone</span>
                    <span>t=end</span>
                  </div>
                </div>

                {/* Real stack configuration rows */}
                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <div className="glass-subtle p-3">
                    <div className="text-[10px] font-mono uppercase text-slate-400">Vision Engine</div>
                    <div className="text-slate-100 font-medium mt-1">MediaPipe Face Mesh</div>
                  </div>
                  <div className="glass-subtle p-3">
                    <div className="text-[10px] font-mono uppercase text-slate-400">Audio DSP</div>
                    <div className="text-slate-100 font-medium mt-1">Librosa + FFmpeg</div>
                  </div>
                  <div className="glass-subtle p-3">
                    <div className="text-[10px] font-mono uppercase text-slate-400">Sync Method</div>
                    <div className="text-slate-100 font-medium mt-1">Cross-Correlation (±1.0 s)</div>
                  </div>
                  <div className="glass-subtle p-3">
                    <div className="text-[10px] font-mono uppercase text-slate-400">Formats</div>
                    <div className="text-slate-100 font-medium mt-1">MP4 · MOV · AVI · WebM</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Capabilities */}
      <section id="capabilities" className="px-4 sm:px-6 py-16 sm:py-20 border-b border-slate-800/80">
        <div className="max-w-6xl mx-auto">
          <div className="max-w-xl mb-12 space-y-2">
            <div className="text-xs font-mono uppercase tracking-wider text-cyan-400">Inspection Modules</div>
            <h2 className="text-2xl sm:text-3xl font-display font-semibold tracking-tight text-white">
              Six deterministic forensic checks in one workflow.
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {capabilities.map(({ icon: Icon, title, desc }) => (
              <div key={title} className="glass-panel-hover p-5 space-y-3">
                <div className="w-9 h-9 rounded-lg border border-slate-800/80 bg-navy-950 flex items-center justify-center text-cyan-400">
                  <Icon className="w-4 h-4" strokeWidth={1.75} />
                </div>
                <h3 className="text-[15px] font-display font-semibold text-slate-100">{title}</h3>
                <p className="text-[13px] text-slate-400 leading-relaxed">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Pipeline */}
      <section id="pipeline" className="px-4 sm:px-6 py-16 sm:py-20 border-b border-slate-800/80">
        <div className="max-w-6xl mx-auto">
          <div className="max-w-xl mb-12 space-y-2">
            <div className="text-xs font-mono uppercase tracking-wider text-cyan-400">Methodology</div>
            <h2 className="text-2xl sm:text-3xl font-display font-semibold tracking-tight text-white">
              How every clip is evaluated.
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {pipelineSteps.map((s) => (
              <div key={s.step} className="glass-panel p-5 space-y-3">
                <span className="text-xs font-mono text-cyan-400">{s.step}</span>
                <h3 className="text-[15px] font-display font-semibold text-white">{s.title}</h3>
                <p className="text-[13px] text-slate-400 leading-relaxed">{s.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="px-4 sm:px-6 py-16">
        <div className="max-w-6xl mx-auto glass-panel p-8 sm:p-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 border-slate-800/80">
          <div className="space-y-1.5">
            <h2 className="text-xl sm:text-2xl font-display font-semibold text-white">
              Run your first forensic screening
            </h2>
            <p className="text-sm text-slate-400 max-w-xl">
              Upload a video file to inspect lip synchronization, facial landmarks, audio spectrograms, and export a PDF summary.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 shrink-0">
            <Link to="/analyze" className="btn-primary py-2.5 px-5">
              <Upload className="w-4 h-4" strokeWidth={1.75} />
              Upload Video
            </Link>
            <Link to="/dashboard" className="btn-secondary py-2.5 px-5">
              Open Console
            </Link>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="mt-auto border-t border-slate-800/80 bg-navy-950 px-4 sm:px-6 py-7">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-400">
          <Logo size={26} />
          <p className="text-center max-w-lg">
            Screening indicators only — not definitive proof of authenticity or manipulation. Benign dubbing, editing, or latency can also affect synchronization.
          </p>
          <div className="flex items-center gap-5 text-slate-400">
            <Link to="/dashboard" className="hover:text-white transition">Console</Link>
            <Link to="/history" className="hover:text-white transition">History</Link>
            <Link to="/about" className="hover:text-white transition">Docs</Link>
          </div>
        </div>
      </footer>
    </div>
  )
}
