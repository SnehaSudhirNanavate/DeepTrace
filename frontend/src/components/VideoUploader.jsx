import React, { useRef, useState } from 'react'
import {
  AlertCircle,
  Film,
  Pause,
  Play,
  ScanEye,
  Trash2,
  UploadCloud,
} from 'lucide-react'
import { formatBytes, formatDuration } from '../utils/helpers'

const ACCEPTED_EXTS = ['.mp4', '.mov', '.avi', '.webm']

export default function VideoUploader({
  file,
  videoUrl,
  videoRef,
  metadata,
  onFileSelect,
  onRemove,
  onAnalyze,
  analyzing,
  error,
  onMetadataLoaded,
}) {
  const inputRef = useRef(null)
  const [dragging, setDragging] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [localError, setLocalError] = useState('')

  const validateAndPick = (picked) => {
    setLocalError('')
    if (!picked) return
    const name = picked.name || ''
    const ext = name.slice(name.lastIndexOf('.')).toLowerCase()
    if (!ACCEPTED_EXTS.includes(ext)) {
      setLocalError(`Unsupported format "${ext}". Please upload MP4, MOV, AVI, or WebM.`)
      return
    }
    if (picked.size > 200 * 1024 * 1024) {
      setLocalError('File exceeds 200 MB limit. Please select a smaller clip.')
      return
    }
    setPlaying(false)
    onFileSelect(picked)
  }

  const handleDrop = (e) => {
    e.preventDefault()
    setDragging(false)
    const dropped = e.dataTransfer?.files?.[0]
    validateAndPick(dropped)
  }

  const togglePlay = () => {
    const v = videoRef?.current
    if (!v) return
    if (v.paused) {
      v.play()
      setPlaying(true)
    } else {
      v.pause()
      setPlaying(false)
    }
  }

  const displayError = localError || error

  return (
    <div className="space-y-4">
      {!file ? (
        <div
          onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          onClick={() => inputRef.current?.click()}
          className={`relative cursor-pointer rounded-2xl border-2 border-dashed p-10 sm:p-14 text-center transition-all duration-300 ${
            dragging
              ? 'border-brass-400 bg-brass-500/10 shadow-glow-cyan'
              : 'border-brass-400/25 bg-navy-900/50 hover:border-brass-400/60 hover:bg-navy-900/80'
          }`}
        >
          <input
            ref={inputRef}
            type="file"
            accept=".mp4,.mov,.avi,.webm,video/*"
            className="hidden"
            onChange={(e) => validateAndPick(e.target.files?.[0])}
          />
          <div className="mx-auto w-16 h-16 rounded-2xl bg-gradient-to-br from-brass-500/20 to-bone-400/20 border border-brass-400/35 flex items-center justify-center mb-5 shadow-glow-cyan">
            <UploadCloud className="w-8 h-8 text-brass-300" />
          </div>
          <h3 className="text-lg sm:text-xl font-display font-semibold text-white">
            Drop Video Evidence Here
          </h3>
          <p className="mt-2 text-sm text-bone-300 max-w-md mx-auto">
            Drag and drop a file or click to browse. Supports MP4, MOV, AVI, and WebM formats (up to 200 MB).
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            {['MP4', 'MOV', 'AVI', 'WebM'].map((fmt) => (
              <span key={fmt} className="cyber-badge border-brass-400/25 bg-navy-950/70 text-brass-300">
                {fmt}
              </span>
            ))}
          </div>
        </div>
      ) : (
        <div className="glass-panel p-5 space-y-4">
          <div className="relative rounded-xl overflow-hidden bg-black border border-brass-400/20 aspect-video max-h-[420px] flex items-center justify-center">
            <video
              ref={videoRef}
              src={videoUrl}
              controls
              className="w-full h-full object-contain bg-black"
              onPlay={() => setPlaying(true)}
              onPause={() => setPlaying(false)}
              onEnded={() => setPlaying(false)}
              onLoadedMetadata={(e) => {
                const v = e.currentTarget
                onMetadataLoaded?.({
                  duration: v.duration,
                  width: v.videoWidth,
                  height: v.videoHeight,
                })
              }}
            />
            {analyzing && (
              <div className="absolute inset-0 bg-navy-950/75 backdrop-blur-sm scan-overlay flex flex-col items-center justify-center text-center p-6">
                <div className="w-16 h-16 rounded-full border-2 border-brass-400/30 border-t-brass-300 animate-spin mb-4" />
                <p className="font-display font-semibold text-brass-300 text-lg">
                  Running Multimodal Forensic Scan
                </p>
                <p className="text-xs font-mono text-bone-200 mt-2 max-w-sm">
                  Extracting frames • Running MediaPipe Face Mesh • Analyzing Librosa audio • Computing lip-sync correlation...
                </p>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="glass-subtle p-3">
              <div className="text-[10px] font-mono uppercase text-bone-300">Filename</div>
              <div className="text-xs font-medium text-white truncate mt-1" title={file.name}>
                {file.name}
              </div>
            </div>
            <div className="glass-subtle p-3">
              <div className="text-[10px] font-mono uppercase text-bone-300">File Size</div>
              <div className="text-xs font-mono text-brass-300 mt-1">{formatBytes(file.size)}</div>
            </div>
            <div className="glass-subtle p-3">
              <div className="text-[10px] font-mono uppercase text-bone-300">Duration</div>
              <div className="text-xs font-mono text-brass-300 mt-1">
                {metadata?.duration ? `${formatDuration(metadata.duration)} (${metadata.duration.toFixed(1)}s)` : 'Loading...'}
              </div>
            </div>
            <div className="glass-subtle p-3">
              <div className="text-[10px] font-mono uppercase text-bone-300">Resolution</div>
              <div className="text-xs font-mono text-bone-200 mt-1">
                {metadata?.width && metadata?.height ? `${metadata.width}×${metadata.height}` : 'Detecting...'}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-2">
              <button onClick={togglePlay} disabled={analyzing} className="btn-secondary py-2 px-3.5 text-xs">
                {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                {playing ? 'Pause' : 'Play'}
              </button>
              <button onClick={onRemove} disabled={analyzing} className="btn-ghost text-rust-300 hover:text-rust-300 hover:bg-rust-500/10 text-xs">
                <Trash2 className="w-4 h-4" />
                Remove Video
              </button>
            </div>

            <button onClick={onAnalyze} disabled={analyzing} className="btn-primary py-2.5 px-6">
              <ScanEye className="w-4 h-4" />
              {analyzing ? 'Analyzing Media...' : 'Analyze Video'}
            </button>
          </div>
        </div>
      )}

      {displayError && (
        <div className="flex items-start gap-3 p-4 rounded-xl border border-rust-400/35 bg-rust-500/10 text-rust-300 text-sm">
          <AlertCircle className="w-5 h-5 shrink-0 text-rust-400 mt-0.5" />
          <span>{displayError}</span>
        </div>
      )}

      <div className="flex items-center gap-2 text-xs text-bone-300 px-1">
        <Film className="w-3.5 h-3.5 text-brass-400" />
        <span>Files are processed locally on your FastAPI server. Temporary uploads are deleted automatically after analysis.</span>
      </div>
    </div>
  )
}
