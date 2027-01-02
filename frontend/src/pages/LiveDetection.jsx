import React, { useState } from 'react'
import { CheckCircle2, Loader2, Save, ShieldAlert } from 'lucide-react'
import Modal from '../components/Modal'
import ReportButton from '../components/ReportButton'
import WebcamView from '../components/WebcamView'
import { useWebcam } from '../hooks/useWebcam'
import { saveLiveSession } from '../services/api'
import { formatScore } from '../utils/helpers'

export default function LiveDetection() {
  const webcam = useWebcam()
  const [saveOpen, setSaveOpen] = useState(false)
  const [sessionName, setSessionName] = useState('Live Monitor Session')
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [savedRecord, setSavedRecord] = useState(null)

  const canSave =
    webcam.transcriptEntries.length > 0 ||
    webcam.syncScore !== null ||
    webcam.voiceStats?.score !== null

  const openSaveModal = () => {
    setSaveError('')
    setSavedRecord(null)
    const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    setSessionName(`Live Session — ${now}`)
    setSaveOpen(true)
  }

  const handleSave = async () => {
    setSaving(true)
    setSaveError('')
    try {
      const payload = {
        session_name: sessionName.trim() || 'Live Monitor Session',
        duration: webcam.timeline.length * 0.22,
        verdict: webcam.liveScreening?.verdict || 'INCONCLUSIVE',
        composite_score: webcam.liveScreening?.compositeScore ?? null,
        lip_sync_score: webcam.syncScore ?? null,
        correlation: webcam.correlation ?? null,
        face_detected: !!webcam.faceDetected,
        voice_stats: webcam.voiceStats || {},
        style_stats: webcam.styleStats || {},
        transcript_entries: webcam.transcriptEntries || [],
        timeline: webcam.timeline || [],
        reasons: webcam.liveScreening?.reasons || [],
      }
      const res = await saveLiveSession(payload)
      setSavedRecord(res)
    } catch (err) {
      setSaveError(err.message || 'Failed to save live session.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-display font-semibold text-slate-100">
            Live Webcam & Microphone Detection
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Real-time lip-sync, FFT voice dynamics, live speech-to-text, and token/phrasing indicators.
          </p>
        </div>

        <button
          type="button"
          onClick={openSaveModal}
          disabled={!canSave}
          className="btn-secondary shrink-0"
          title={canSave ? 'Save session to History & export PDF' : 'Start live monitoring first to collect data'}
        >
          <Save className="w-4 h-4 text-cyan-400" strokeWidth={1.75} />
          Save & Export Report
        </button>
      </div>

      <WebcamView webcam={webcam} />

      <div className="glass-subtle p-4 border-cyan-400/25 flex items-start gap-3 text-xs text-slate-300">
        <ShieldAlert className="w-4 h-4 text-cyan-300 shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <strong className="text-cyan-300">Important Limitation:</strong> Live synchronization, voice FFT, and phrasing checks are screening indicators only—
          <strong className="text-white">not definitive proof of authenticity or manipulation</strong>.
        </p>
      </div>

      {/* Save Live Session & PDF Export Modal */}
      <Modal
        open={saveOpen}
        onClose={() => setSaveOpen(false)}
        title="Save Live Screening Session"
        subtitle="Archive this live run in SQLite Case History and export a ReportLab PDF."
        maxWidth="max-w-xl"
        footer={
          savedRecord ? (
            <>
              <button type="button" onClick={() => setSaveOpen(false)} className="btn-secondary py-2 px-4 text-xs">
                Done
              </button>
              <ReportButton
                analysisId={savedRecord.id}
                filename={savedRecord.filename}
                className="py-2 px-4 text-xs"
              />
            </>
          ) : (
            <>
              <button type="button" onClick={() => setSaveOpen(false)} className="btn-secondary py-2 px-4 text-xs">
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="btn-primary py-2 px-4 text-xs"
              >
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                {saving ? 'Saving...' : 'Save to Case History'}
              </button>
            </>
          )
        }
      >
        {savedRecord ? (
          <div className="rounded-lg border border-emerald-400/35 bg-emerald-500/10 p-4 space-y-2">
            <div className="flex items-center gap-2 text-emerald-300 font-medium text-sm">
              <CheckCircle2 className="w-4 h-4" />
              Session saved to SQLite Case History
            </div>
            <p className="text-xs text-slate-300">
              <strong>{savedRecord.filename}</strong> is now visible in Overview & Case History. Click <strong>Download PDF Report</strong> below to export the transcript and screening indicators.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="live-session-name" className="text-xs font-mono uppercase text-slate-400">
                Session Name
              </label>
              <input
                id="live-session-name"
                type="text"
                value={sessionName}
                onChange={(e) => setSessionName(e.target.value)}
                placeholder="e.g. Demo Check — Speaker A"
                className="w-full px-3 py-2 rounded-lg bg-navy-950 border border-slate-800/80 text-sm text-slate-100 focus:outline-none focus:border-cyan-400/60"
              />
            </div>

            <div className="grid grid-cols-3 gap-2.5 text-center">
              <div className="glass-subtle p-2.5">
                <div className="text-[10px] font-mono uppercase text-slate-400">Lip-Sync</div>
                <div className="text-sm font-mono font-semibold text-cyan-300 mt-0.5">
                  {formatScore(webcam.syncScore)}
                </div>
              </div>
              <div className="glass-subtle p-2.5">
                <div className="text-[10px] font-mono uppercase text-slate-400">Voice Signal</div>
                <div className="text-sm font-mono font-semibold text-slate-100 mt-0.5">
                  {formatScore(webcam.voiceStats?.score)}
                </div>
              </div>
              <div className="glass-subtle p-2.5">
                <div className="text-[10px] font-mono uppercase text-slate-400">Words / Tokens</div>
                <div className="text-sm font-mono font-semibold text-slate-100 mt-0.5">
                  {webcam.styleStats?.wordCount || 0} / ~{webcam.styleStats?.estimatedTokens || 0}
                </div>
              </div>
            </div>

            <div className="glass-subtle p-3 space-y-1 text-xs">
              <div className="text-[10px] font-mono uppercase text-slate-400">Current Screening Verdict</div>
              <div className="font-medium text-slate-100">{webcam.liveScreening?.verdict || 'INCONCLUSIVE'}</div>
              <div className="text-slate-400 leading-relaxed">
                {(webcam.liveScreening?.reasons || []).join(' ')}
              </div>
            </div>

            {webcam.transcriptEntries.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[10px] font-mono uppercase text-slate-400">
                  Transcript Lines Captured ({webcam.transcriptEntries.length})
                </div>
                <div className="glass-subtle p-3 max-h-36 overflow-y-auto space-y-1 text-xs text-slate-300">
                  {webcam.transcriptEntries.map((e) => (
                    <p key={e.id}>
                      <span className="font-mono text-slate-400 mr-2">[{e.time}]</span>
                      {e.text}
                    </p>
                  ))}
                </div>
              </div>
            )}

            {saveError && (
              <div className="p-3 rounded-lg border border-rose-400/35 bg-rose-500/10 text-xs text-rose-300">
                {saveError}
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  )
}
