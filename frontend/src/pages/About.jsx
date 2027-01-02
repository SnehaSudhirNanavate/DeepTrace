import React from 'react'
import { CheckCircle2, Cpu, Layers, ShieldAlert } from 'lucide-react'
import Logo from '../components/Logo'

const objectives = [
  'Identify lip-sync inconsistencies between mouth kinematics and speech energy.',
  'Evaluate audio-video alignment via global cross-correlation and sliding time windows.',
  'Track facial landmarks and Mouth Aspect Ratio (MAR) with MediaPipe Face Mesh.',
  'Inspect audio waveform, RMS energy, spectrogram, SNR, and abrupt transitions via Librosa.',
  'Export structured, reproducible PDF forensic screening reports with explicit limitations.',
]

const stack = [
  { group: 'Frontend', items: 'React, Vite, Tailwind CSS, Recharts, Lucide Icons' },
  { group: 'Backend', items: 'Python 3.12, FastAPI, Uvicorn, Pydantic' },
  { group: 'Computer Vision', items: 'OpenCV, MediaPipe Face Mesh (478 landmarks)' },
  { group: 'Audio & Signal', items: 'FFmpeg (bundled via imageio-ffmpeg), Librosa, NumPy, SciPy' },
  { group: 'Storage & Export', items: 'SQLite, ReportLab PDF, Matplotlib' },
  { group: 'Live Capture', items: 'Browser MediaDevices API + Web Audio API' },
]

export default function About() {
  return (
    <div className="space-y-6 max-w-4xl">
      <div className="glass-panel p-6 flex flex-col sm:flex-row items-start sm:items-center gap-5">
        <Logo size={54} showText={false} />
        <div className="space-y-1">
          <div className="text-[11px] font-mono uppercase tracking-wider text-brass-400">Documentation</div>
          <h1 className="text-2xl font-display font-semibold text-slate-900">DeepTrace Forensic Lab</h1>
          <p className="text-sm text-bone-300">
            Multimodal deepfake screening and digital media verification workbench.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="glass-panel p-5">
          <div className="text-[10px] font-mono uppercase tracking-wider text-bone-400">Category</div>
          <div className="text-sm font-medium text-slate-900 mt-1">
            Computer Vision & Audio Signal Forensics
          </div>
        </div>
        <div className="glass-panel p-5">
          <div className="text-[10px] font-mono uppercase tracking-wider text-bone-400">Domain</div>
          <div className="text-sm font-medium text-slate-900 mt-1">
            Multimodal Media Verification & Synchronization Screening
          </div>
        </div>
      </div>

      <div className="glass-panel p-6 space-y-2.5">
        <div className="flex items-center gap-2 text-bone-100">
          <Layers className="w-4 h-4 text-brass-400" strokeWidth={1.75} />
          <h2 className="font-display font-semibold text-slate-900 text-base">Overview</h2>
        </div>
        <p className="text-sm text-bone-200 leading-relaxed">
          DeepTrace examines video frames, facial movements, audio signals, and lip synchronization to highlight measurable inconsistencies associated with manipulated media. Rather than wrapping an opaque classifier, every metric is computed deterministically from open-source computer vision and signal-processing libraries so results remain inspectable and reproducible.
        </p>
      </div>

      <div className="glass-panel p-6 space-y-3">
        <div className="flex items-center gap-2 text-bone-100">
          <CheckCircle2 className="w-4 h-4 text-sage-400" strokeWidth={1.75} />
          <h2 className="font-display font-semibold text-slate-900 text-base">Core Objectives</h2>
        </div>
        <ul className="space-y-2">
          {objectives.map((obj, idx) => (
            <li key={idx} className="flex items-start gap-2.5 text-sm text-bone-200">
              <span className="w-1.5 h-1.5 rounded-full bg-brass-400 mt-2 shrink-0" />
              <span>{obj}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="glass-panel p-6 space-y-4">
        <div className="flex items-center gap-2 text-bone-100">
          <Cpu className="w-4 h-4 text-brass-400" strokeWidth={1.75} />
          <h2 className="font-display font-semibold text-slate-900 text-base">Architecture Stack</h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {stack.map((row) => (
            <div key={row.group} className="glass-subtle p-3.5">
              <div className="text-[10px] font-mono uppercase text-brass-400">{row.group}</div>
              <div className="text-xs text-bone-100 mt-1 leading-relaxed">{row.items}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-lg border border-amber-500/25 bg-amber-50 p-5 space-y-1.5">
        <div className="flex items-center gap-2 text-amber-800 font-medium text-sm">
          <ShieldAlert className="w-4 h-4" strokeWidth={1.75} />
          <span>Methodology Transparency & Limitations</span>
        </div>
        <p className="text-xs text-bone-200 leading-relaxed">
          DeepTrace does not ship a custom-trained deepfake neural network or a pretrained SyncNet checkpoint by default.
          All indicators come from MediaPipe Face Mesh, OpenCV frame analysis, Librosa acoustic metrics, and cross-correlation. Synchronization mismatches can also occur due to dubbing, editing, latency, compression, or recording conditions, and high correlation does not prove authenticity.
        </p>
      </div>
    </div>
  )
}
