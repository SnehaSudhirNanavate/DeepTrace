import React, { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { AudioLines, FileVideo, FolderOpen, Loader2, Play, RefreshCw, Upload } from 'lucide-react'
import AudioWaveform from '../components/AudioWaveform'
import Modal from '../components/Modal'
import ReportButton from '../components/ReportButton'
import ResultCard from '../components/ResultCard'
import VideoUploader from '../components/VideoUploader'
import { analyzeAudio, analyzeDemoFile, analyzeVideo, getAnalysisById, getDemoFiles } from '../services/api'
import { formatBytes } from '../utils/helpers'

export default function VideoAnalysis() {
  const [searchParams, setSearchParams] = useSearchParams()
  const historyId = searchParams.get('id')

  const videoRef = useRef(null)
  const [mode, setMode] = useState('video') // video | audio
  const [file, setFile] = useState(null)
  const [videoUrl, setVideoUrl] = useState('')
  const [metadata, setMetadata] = useState(null)
  const [analyzing, setAnalyzing] = useState(false)
  const [uploadProgress, setUploadProgress] = useState(0)
  const [error, setError] = useState('')
  const [result, setResult] = useState(null)
  const [loadingHistory, setLoadingHistory] = useState(false)

  // Standalone audio state
  const [audioFile, setAudioFile] = useState(null)

  // Demo sample library modal state
  const [demoModalOpen, setDemoModalOpen] = useState(false)
  const [demoLoading, setDemoLoading] = useState(false)
  const [demoFiles, setDemoFiles] = useState({ videos: [], audios: [] })
  const [demoError, setDemoError] = useState('')
  const [runningDemoName, setRunningDemoName] = useState('')

  const openDemoPicker = async () => {
    setDemoModalOpen(true)
    setDemoError('')
    setDemoLoading(true)
    try {
      const res = await getDemoFiles()
      setDemoFiles(res)
    } catch (err) {
      setDemoError(err.message || 'Could not load built-in demo files.')
    } finally {
      setDemoLoading(false)
    }
  }

  const handleRunDemo = async (kind, name) => {
    setRunningDemoName(name)
    setDemoError('')
    setError('')
    try {
      const res = await analyzeDemoFile(kind, name)
      setDemoModalOpen(false)
      setMode(kind)
      setResult(res)
    } catch (err) {
      setDemoError(err.message || 'Demo analysis failed.')
    } finally {
      setRunningDemoName('')
    }
  }

  useEffect(() => {
    if (!historyId) return
    let active = true
    setLoadingHistory(true)
    setError('')
    getAnalysisById(historyId)
      .then((res) => {
        if (!active) return
        setResult(res)
        if (res.analysis_type === 'audio') setMode('audio')
        else setMode('video')
      })
      .catch((err) => {
        if (active) setError(err.message || 'Could not load stored analysis.')
      })
      .finally(() => {
        if (active) setLoadingHistory(false)
      })
    return () => { active = false }
  }, [historyId])

  useEffect(() => {
    return () => {
      if (videoUrl) URL.revokeObjectURL(videoUrl)
    }
  }, [videoUrl])

  const handleFileSelect = (picked) => {
    if (videoUrl) URL.revokeObjectURL(videoUrl)
    setFile(picked)
    setVideoUrl(URL.createObjectURL(picked))
    setMetadata(null)
    setResult(null)
    setError('')
    if (historyId) setSearchParams({})
  }

  const handleRemove = () => {
    if (videoUrl) URL.revokeObjectURL(videoUrl)
    setFile(null)
    setVideoUrl('')
    setMetadata(null)
    setResult(null)
    setError('')
    setUploadProgress(0)
    if (historyId) setSearchParams({})
  }

  const handleAnalyzeVideo = async () => {
    if (!file || analyzing) return
    setAnalyzing(true)
    setError('')
    setUploadProgress(0)
    try {
      const data = await analyzeVideo(file, (pct) => setUploadProgress(pct))
      setResult(data)
    } catch (err) {
      setError(err.message || 'Video analysis failed.')
    } finally {
      setAnalyzing(false)
    }
  }

  const handleAnalyzeAudio = async () => {
    if (!audioFile || analyzing) return
    setAnalyzing(true)
    setError('')
    try {
      const data = await analyzeAudio(audioFile)
      setResult(data)
    } catch (err) {
      setError(err.message || 'Audio analysis failed.')
    } finally {
      setAnalyzing(false)
    }
  }

  const handleSeekVideo = (seconds) => {
    const v = videoRef.current
    if (!v) return
    v.scrollIntoView({ behavior: 'smooth', block: 'center' })
    v.currentTime = Math.max(0, Number(seconds) || 0)
    v.play().catch(() => {})
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-display font-semibold text-white">
            {mode === 'video' ? 'Multimodal Video Analysis' : 'Audio Signal Analysis'}
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            {mode === 'video'
              ? 'Upload a video to run OpenCV, FFmpeg, MediaPipe Face Mesh, Librosa, and lip-sync correlation.'
              : 'Upload an audio or video file to inspect waveform, spectrogram, SNR, and energy transitions.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {!historyId && (
            <button type="button" onClick={openDemoPicker} className="btn-secondary py-2 px-3.5 text-xs">
              <FolderOpen className="w-4 h-4 text-cyan-400" strokeWidth={1.75} />
              Load Demo Clip
            </button>
          )}
          <div className="inline-flex rounded-xl p-1 bg-navy-900 border border-slate-800/80">
          <button
            onClick={() => { setMode('video'); setResult(null); setError('') }}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium transition ${
              mode === 'video' ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-400/35' : 'text-slate-400 hover:text-white'
            }`}
          >
            <FileVideo className="w-4 h-4" />
            Video + Lip-Sync
          </button>
          <button
            onClick={() => { setMode('audio'); setResult(null); setError('') }}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium transition ${
              mode === 'audio' ? 'bg-slate-400/20 text-slate-100 border border-slate-400/35' : 'text-slate-400 hover:text-white'
            }`}
          >
            <AudioLines className="w-4 h-4" />
            Audio Only
          </button>
        </div>
        </div>
      </div>

      {/* Demo Sample Library Modal */}
      <Modal
        open={demoModalOpen}
        onClose={() => { if (!runningDemoName) setDemoModalOpen(false) }}
        title="Load Built-In Demo Media"
        subtitle="Run any verified sample video or audio clip straight through the live backend pipeline."
        maxWidth="max-w-2xl"
        footer={
          <button
            type="button"
            disabled={!!runningDemoName}
            onClick={() => setDemoModalOpen(false)}
            className="btn-secondary py-2 px-4 text-xs"
          >
            Close
          </button>
        }
      >
        {demoLoading ? (
          <div className="py-10 flex items-center justify-center gap-2 text-sm text-slate-400">
            <Loader2 className="w-4 h-4 animate-spin text-cyan-400" />
            Scanning demo_videos/ and demo_audios/...
          </div>
        ) : (
          <div className="space-y-5">
            {demoError && (
              <div className="p-3 rounded-lg border border-rose-400/35 bg-rose-500/10 text-xs text-rose-300">
                {demoError}
              </div>
            )}

            <div className="space-y-2">
              <div className="text-[11px] font-mono uppercase text-cyan-300">
                Demo Videos ({demoFiles.videos.length})
              </div>
              {demoFiles.videos.length === 0 ? (
                <p className="text-xs text-slate-400">No clips found in demo_videos/.</p>
              ) : (
                <div className="space-y-2">
                  {demoFiles.videos.map((item) => (
                    <div key={item.name} className="glass-subtle p-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-xs font-mono font-semibold text-slate-100 truncate">{item.name}</div>
                        <div className="text-[11px] text-slate-400 mt-0.5">{item.description} · {formatBytes(item.size)}</div>
                      </div>
                      <button
                        type="button"
                        disabled={!!runningDemoName}
                        onClick={() => handleRunDemo('video', item.name)}
                        className="btn-primary py-1.5 px-3 text-xs shrink-0"
                      >
                        {runningDemoName === item.name ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                        {runningDemoName === item.name ? 'Running...' : 'Analyze'}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-2">
              <div className="text-[11px] font-mono uppercase text-cyan-300">
                Demo Audios ({demoFiles.audios.length})
              </div>
              {demoFiles.audios.length === 0 ? (
                <p className="text-xs text-slate-400">No files found in demo_audios/.</p>
              ) : (
                <div className="space-y-2">
                  {demoFiles.audios.map((item) => (
                    <div key={item.name} className="glass-subtle p-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-xs font-mono font-semibold text-slate-100 truncate">{item.name}</div>
                        <div className="text-[11px] text-slate-400 mt-0.5">{item.description} · {formatBytes(item.size)}</div>
                      </div>
                      <button
                        type="button"
                        disabled={!!runningDemoName}
                        onClick={() => handleRunDemo('audio', item.name)}
                        className="btn-secondary py-1.5 px-3 text-xs shrink-0"
                      >
                        {runningDemoName === item.name ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                        {runningDemoName === item.name ? 'Running...' : 'Analyze'}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      {loadingHistory ? (
        <div className="glass-panel p-14 flex items-center justify-center gap-3 text-slate-300">
          <Loader2 className="w-5 h-5 animate-spin text-cyan-400" />
          Loading stored analysis record...
        </div>
      ) : mode === 'video' ? (
        <>
          {!historyId && (
            <VideoUploader
              file={file}
              videoUrl={videoUrl}
              videoRef={videoRef}
              metadata={metadata}
              onFileSelect={handleFileSelect}
              onRemove={handleRemove}
              onAnalyze={handleAnalyzeVideo}
              analyzing={analyzing}
              error={error}
              onMetadataLoaded={(m) => setMetadata(m)}
            />
          )}

          {analyzing && uploadProgress > 0 && uploadProgress < 100 && (
            <div className="glass-panel p-4">
              <div className="flex justify-between text-xs font-mono text-cyan-300 mb-2">
                <span>Uploading video payload...</span>
                <span>{uploadProgress}%</span>
              </div>
              <div className="h-2 rounded-full bg-navy-800 overflow-hidden">
                <div className="h-full bg-gradient-to-r from-cyan-500 to-cyan-400 transition-all" style={{ width: `${uploadProgress}%` }} />
              </div>
            </div>
          )}

          {historyId && result && (
            <div className="flex items-center justify-between glass-subtle px-4 py-3 text-xs">
              <span className="text-slate-300">
                Viewing stored analysis record from SQLite history.
              </span>
              <button onClick={handleRemove} className="btn-ghost text-xs py-1">
                <RefreshCw className="w-3.5 h-3.5" />
                Analyze New Video
              </button>
            </div>
          )}

          {result && result.analysis_type !== 'audio' && (
            <div className="pt-2">
              <ResultCard result={result} onSeekVideo={videoUrl ? handleSeekVideo : undefined} />
            </div>
          )}
        </>
      ) : (
        <div className="space-y-5">
          {!historyId && (
            <div className="glass-panel p-6 space-y-4">
              <label className="block border-2 border-dashed border-slate-400/30 rounded-2xl p-8 text-center cursor-pointer hover:border-slate-400/60 transition">
                <input
                  type="file"
                  accept=".wav,.mp3,.m4a,.ogg,.flac,.aac,.mp4,.webm,.mov,.avi,audio/*"
                  className="hidden"
                  onChange={(e) => {
                    setAudioFile(e.target.files?.[0] || null)
                    setResult(null)
                    setError('')
                  }}
                />
                <Upload className="w-8 h-8 text-slate-300 mx-auto mb-3" />
                <div className="font-display font-semibold text-white">
                  {audioFile ? audioFile.name : 'Choose an audio or video file for spectral analysis'}
                </div>
                <p className="text-xs text-slate-400 mt-1">Supports WAV, MP3, M4A, OGG, FLAC, or video containers.</p>
              </label>

              {error && <div className="text-xs text-rose-300 bg-rose-500/10 border border-rose-400/35 rounded-xl p-3">{error}</div>}

              <div className="flex justify-end">
                <button
                  onClick={handleAnalyzeAudio}
                  disabled={!audioFile || analyzing}
                  className="btn-primary"
                >
                  {analyzing ? <Loader2 className="w-4 h-4 animate-spin" /> : <AudioLines className="w-4 h-4" />}
                  {analyzing ? 'Analyzing Audio...' : 'Analyze Audio'}
                </button>
              </div>
            </div>
          )}

          {result && result.audio_analysis && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4 glass-panel p-5">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-display font-semibold text-white">{result.filename}</h3>
                    {(() => {
                      const av = result.media_verdicts?.audio
                      const label = av?.label || (result.audio_analysis.score >= 70 ? 'LIKELY REAL' : result.audio_analysis.score < 58 ? 'LIKELY FAKE / SUSPICIOUS' : 'INCONCLUSIVE')
                      const isReal = label.includes('REAL')
                      const isFake = label.includes('FAKE') || label.includes('SUSPICIOUS')
                      const cls = isReal
                        ? 'border-emerald-400/35 bg-emerald-500/10 text-emerald-300'
                        : isFake
                        ? 'border-rose-400/35 bg-rose-500/10 text-rose-300'
                        : 'border-amber-400/35 bg-amber-500/10 text-amber-300'
                      return (
                        <span className={`cyber-badge ${cls}`}>
                          Audio: {label}
                        </span>
                      )
                    })()}
                  </div>
                  <p className="text-xs text-slate-400 max-w-2xl">
                    {result.media_verdicts?.audio?.reason || result.overall_summary}
                  </p>
                </div>
                <ReportButton analysisId={result.id} filename={result.filename} />
              </div>
              <AudioWaveform audioAnalysis={result.audio_analysis} />
            </div>
          )}
        </div>
      )}
    </div>
  )
}
