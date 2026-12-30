import React from 'react'
import { ShieldAlert } from 'lucide-react'
import WebcamView from '../components/WebcamView'
import { useWebcam } from '../hooks/useWebcam'

export default function LiveDetection() {
  const webcam = useWebcam()

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-display font-bold text-white">
          Live Webcam & Microphone Detection
        </h1>
        <p className="text-sm text-bone-300 mt-1">
          Real-time rolling-window comparison between facial mouth movement and microphone speech energy.
        </p>
      </div>

      <WebcamView webcam={webcam} />

      <div className="glass-subtle p-4 border-amber-400/25 flex items-start gap-3 text-xs text-bone-200">
        <ShieldAlert className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <strong className="text-amber-200">Important Limitation:</strong> Live synchronization monitoring is designed for screening and demonstration only.
          It is <strong className="text-white">not definitive proof of authenticity or manipulation</strong>, and correlation can fluctuate due to lighting, head angle, camera frame rate, microphone delay, or background noise.
        </p>
      </div>
    </div>
  )
}
