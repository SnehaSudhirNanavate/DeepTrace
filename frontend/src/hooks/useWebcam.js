import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { analyzeLiveFrame } from '../services/api'
import { pearsonCorrelation } from '../utils/helpers'
import {
  analyzeTranscriptStyle,
  computeAudioVoiceMetrics,
  evaluateLiveScreening,
  evaluateVoiceDynamics,
} from '../utils/speechForensics'

const MAX_TIMELINE_POINTS = 60 // ~12s rolling window at 5 samples/sec

export function useWebcam() {
  const videoRef = useRef(null)
  const overlayCanvasRef = useRef(null)
  const captureCanvasRef = useRef(null)
  const streamRef = useRef(null)
  const audioCtxRef = useRef(null)
  const analyserRef = useRef(null)
  const freqDataRef = useRef(null)
  const timeDataRef = useRef(null)
  const timerRef = useRef(null)
  const inFlightRef = useRef(false)
  const prevGrayRef = useRef(null)
  const bufferRef = useRef([])
  const tickRef = useRef(0)
  const recognitionRef = useRef(null)
  const runningRef = useRef(false)
  const transcriptIdRef = useRef(0)
  const activeVoiceSamplesRef = useRef([])
  const sessionStartRef = useRef(null)

  const [isRunning, setIsRunning] = useState(false)
  const [cameraStatus, setCameraStatus] = useState('idle') // idle | requesting | active | denied | error
  const [micStatus, setMicStatus] = useState('idle')
  const [errorMessage, setErrorMessage] = useState('')
  const [detectionMode, setDetectionMode] = useState('mediapipe_backend')
  const [faceDetected, setFaceDetected] = useState(false)
  const [faceCount, setFaceCount] = useState(0)
  const [marValue, setMarValue] = useState(0)
  const [mouthActive, setMouthActive] = useState(false)
  const [audioLevel, setAudioLevel] = useState(0)
  const [speechActive, setSpeechActive] = useState(false)
  const [syncStatus, setSyncStatus] = useState('Waiting for data...')
  const [syncScore, setSyncScore] = useState(null)
  const [correlation, setCorrelation] = useState(null)
  const [timeline, setTimeline] = useState([])
  const [transcriptEntries, setTranscriptEntries] = useState([])
  const [interimTranscript, setInterimTranscript] = useState('')
  const [transcriptStatus, setTranscriptStatus] = useState('idle') // idle | listening | unsupported | error
  const [transcriptError, setTranscriptError] = useState('')
  const [voiceMetrics, setVoiceMetrics] = useState({ rms: 0, zcr: 0, centroidHz: 0, flatness: 0 })
  const [voiceStats, setVoiceStats] = useState(() => evaluateVoiceDynamics([]))
  const [elapsedSec, setElapsedSec] = useState(0)

  const drawLandmarks = useCallback((result) => {
    const canvas = overlayCanvasRef.current
    const video = videoRef.current
    if (!canvas || !video) return
    const w = video.videoWidth || 640
    const h = video.videoHeight || 480
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w
      canvas.height = h
    }
    const ctx = canvas.getContext('2d')
    ctx.clearRect(0, 0, w, h)

    if (!result || !result.face_detected) return

    // Bounding box corner brackets
    if (result.bbox) {
      const bx = result.bbox.x * w
      const by = result.bbox.y * h
      const bw = result.bbox.w * w
      const bh = result.bbox.h * h
      const len = Math.max(12, Math.min(bw, bh) * 0.18)
      ctx.strokeStyle = '#c89b52'
      ctx.lineWidth = 2.5
      ctx.beginPath()
      ctx.moveTo(bx, by + len); ctx.lineTo(bx, by); ctx.lineTo(bx + len, by)
      ctx.moveTo(bx + bw - len, by); ctx.lineTo(bx + bw, by); ctx.lineTo(bx + bw, by + len)
      ctx.moveTo(bx, by + bh - len); ctx.lineTo(bx, by + bh); ctx.lineTo(bx + len, by + bh)
      ctx.moveTo(bx + bw - len, by + bh); ctx.lineTo(bx + bw, by + bh); ctx.lineTo(bx + bw, by + bh - len)
      ctx.stroke()
    }

    const drawPoly = (pts, stroke, width = 1.6, close = true) => {
      if (!pts || !pts.length) return
      ctx.strokeStyle = stroke
      ctx.lineWidth = width
      ctx.beginPath()
      pts.forEach(([px, py], i) => {
        if (i === 0) ctx.moveTo(px * w, py * h)
        else ctx.lineTo(px * w, py * h)
      })
      if (close) ctx.closePath()
      ctx.stroke()
    }

    drawPoly(result.face_oval, 'rgba(200, 155, 82, 0.55)', 1.4)
    drawPoly(result.left_eye, 'rgba(236, 234, 228, 0.75)', 1.4)
    drawPoly(result.right_eye, 'rgba(236, 234, 228, 0.75)', 1.4)
    drawPoly(result.mouth_outer, 'rgba(200, 155, 82, 0.8)', 1.5)
    drawPoly(result.mouth_inner, result.mar > 0.25 ? '#c89b52' : '#6f9e83', 2.2)
  }, [])

  const stopSpeechRecognition = useCallback(() => {
    const rec = recognitionRef.current
    if (rec) {
      rec.onresult = null
      rec.onerror = null
      rec.onend = null
      try {
        rec.stop()
      } catch {
        // ignore already-stopped errors
      }
      recognitionRef.current = null
    }
    setInterimTranscript('')
    setTranscriptStatus((prev) => (prev === 'unsupported' ? prev : 'idle'))
  }, [])

  const startSpeechRecognition = useCallback(() => {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!SpeechRec) {
      setTranscriptStatus('unsupported')
      setTranscriptError('Live speech-to-text requires Chrome or Microsoft Edge (Web Speech API).')
      return
    }
    setTranscriptError('')
    try {
      const rec = new SpeechRec()
      rec.continuous = true
      rec.interimResults = true
      rec.lang = 'en-US'

      rec.onstart = () => {
        setTranscriptStatus('listening')
      }

      rec.onresult = (event) => {
        let interim = ''
        const finals = []
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const piece = event.results[i][0]?.transcript || ''
          if (event.results[i].isFinal) {
            const trimmed = piece.trim()
            if (trimmed) finals.push(trimmed)
          } else {
            interim += piece
          }
        }
        if (finals.length > 0) {
          const stamp = new Date().toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          })
          setTranscriptEntries((prev) => [
            ...prev,
            ...finals.map((text) => ({
              id: ++transcriptIdRef.current,
              time: stamp,
              text,
            })),
          ])
        }
        setInterimTranscript(interim.trim())
      }

      rec.onerror = (evt) => {
        if (evt.error === 'no-speech' || evt.error === 'aborted') return
        if (evt.error === 'not-allowed' || evt.error === 'service-not-allowed') {
          setTranscriptStatus('error')
          setTranscriptError('Speech recognition permission blocked by the browser.')
        } else if (evt.error === 'network') {
          setTranscriptStatus('error')
          setTranscriptError('Speech recognition network service unavailable.')
        } else {
          setTranscriptError(`Speech recognition: ${evt.error}`)
        }
      }

      rec.onend = () => {
        // Keep listening continuously across natural pauses while live session is active
        if (runningRef.current) {
          try {
            rec.start()
          } catch {
            // ignore transient restart race
          }
        }
      }

      recognitionRef.current = rec
      rec.start()
    } catch (err) {
      setTranscriptStatus('error')
      setTranscriptError(err.message || 'Could not start speech recognition.')
    }
  }, [])

  const clearTranscript = useCallback(() => {
    setTranscriptEntries([])
    setInterimTranscript('')
  }, [])

  const stopDetection = useCallback(() => {
    runningRef.current = false
    stopSpeechRecognition()
    if (timerRef.current) {
      clearInterval(timerRef.current)
      timerRef.current = null
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop())
      streamRef.current = null
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {})
      audioCtxRef.current = null
    }
    analyserRef.current = null
    prevGrayRef.current = null
    if (videoRef.current) {
      videoRef.current.srcObject = null
    }
    if (overlayCanvasRef.current) {
      const ctx = overlayCanvasRef.current.getContext('2d')
      ctx.clearRect(0, 0, overlayCanvasRef.current.width, overlayCanvasRef.current.height)
    }
    setIsRunning(false)
    setCameraStatus('idle')
    setMicStatus('idle')
    setFaceDetected(false)
    setFaceCount(0)
    setAudioLevel(0)
    setSpeechActive(false)
    setMouthActive(false)
    setSyncStatus('Detection stopped.')
  }, [])

  const computeLocalMotionProxy = useCallback((ctx, w, h) => {
    // Fallback lightweight motion energy in lower-center region when backend MediaPipe endpoint is unreachable
    const sx = Math.floor(w * 0.35)
    const sy = Math.floor(h * 0.55)
    const sw = Math.floor(w * 0.3)
    const sh = Math.floor(h * 0.25)
    const img = ctx.getImageData(sx, sy, sw, sh).data
    const curr = new Uint8Array(sw * sh)
    let diffSum = 0
    for (let i = 0, p = 0; i < img.length; i += 4, p++) {
      const g = (img[i] * 0.299 + img[i + 1] * 0.587 + img[i + 2] * 0.114) | 0
      curr[p] = g
      if (prevGrayRef.current && prevGrayRef.current.length === curr.length) {
        diffSum += Math.abs(g - prevGrayRef.current[p])
      }
    }
    prevGrayRef.current = curr
    return Math.min(1, diffSum / (sw * sh * 25))
  }, [])

  const sampleStep = useCallback(async () => {
    const video = videoRef.current
    if (!video || video.readyState < 2) return

    // 1. Sample microphone RMS + real-time FFT voice characteristics
    let rms = 0
    if (analyserRef.current && timeDataRef.current && freqDataRef.current) {
      analyserRef.current.getByteTimeDomainData(timeDataRef.current)
      analyserRef.current.getByteFrequencyData(freqDataRef.current)
      const sr = audioCtxRef.current?.sampleRate || 48000
      const vm = computeAudioVoiceMetrics(freqDataRef.current, timeDataRef.current, sr)
      rms = vm.rms
      setVoiceMetrics(vm)
      if (rms * 6.5 > 0.14) {
        activeVoiceSamplesRef.current = [...activeVoiceSamplesRef.current, vm].slice(-80)
        setVoiceStats(evaluateVoiceDynamics(activeVoiceSamplesRef.current))
      }
    }
    if (sessionStartRef.current) {
      setElapsedSec(Math.max(0, (Date.now() - sessionStartRef.current) / 1000))
    }
    const normAudio = Math.min(1, rms * 6.5)
    const isSpeaking = normAudio > 0.14
    setAudioLevel(normAudio)
    setSpeechActive(isSpeaking)

    // 2. Capture frame to offscreen canvas
    if (!captureCanvasRef.current) {
      captureCanvasRef.current = document.createElement('canvas')
    }
    const capCanvas = captureCanvasRef.current
    const cw = 320
    const ch = Math.max(180, Math.round((video.videoHeight / Math.max(1, video.videoWidth)) * cw))
    capCanvas.width = cw
    capCanvas.height = ch
    const ctx = capCanvas.getContext('2d', { willReadFrequently: true })
    ctx.drawImage(video, 0, 0, cw, ch)

    let mouthVal = 0
    let detected = false

    // 3. Call backend MediaPipe Face Mesh endpoint (avoid overlapping requests)
    if (!inFlightRef.current) {
      inFlightRef.current = true
      try {
        const blob = await new Promise((resolve) => capCanvas.toBlob(resolve, 'image/jpeg', 0.65))
        if (blob) {
          const res = await analyzeLiveFrame(blob)
          setDetectionMode(res.method || 'mediapipe_face_mesh')
          detected = !!res.face_detected
          setFaceDetected(detected)
          setFaceCount(res.face_count || 0)
          const rawMar = Number(res.mar || 0)
          setMarValue(rawMar)
          mouthVal = Math.min(1, rawMar * 2.2)
          setMouthActive(rawMar > 0.18)
          drawLandmarks(res)
        }
      } catch {
        setDetectionMode('local_motion_fallback')
        const motion = computeLocalMotionProxy(ctx, cw, ch)
        mouthVal = motion
        detected = false
        setFaceDetected(false)
        setMouthActive(motion > 0.2)
        drawLandmarks(null)
      } finally {
        inFlightRef.current = false
      }
    } else {
      return
    }

    // 4. Rolling-window synchronization evaluation
    tickRef.current += 1
    const nextPoint = {
      t: `${tickRef.current}`,
      mouth: Number(mouthVal.toFixed(3)),
      audio: Number(normAudio.toFixed(3)),
    }
    const buf = [...bufferRef.current, nextPoint].slice(-MAX_TIMELINE_POINTS)
    bufferRef.current = buf
    setTimeline(buf)

    if (buf.length >= 12) {
      const mArr = buf.map((p) => p.mouth)
      const aArr = buf.map((p) => p.audio)
      const avgAudio = aArr.reduce((s, x) => s + x, 0) / aArr.length
      const avgMouth = mArr.reduce((s, x) => s + x, 0) / mArr.length
      const r = pearsonCorrelation(mArr, aArr)
      setCorrelation(r)

      if (!detected && detectionMode !== 'local_motion_fallback') {
        setSyncStatus('No face detected — position face in frame')
        setSyncScore(null)
      } else if (avgAudio < 0.08 && avgMouth < 0.2) {
        setSyncStatus('Quiet / idle — speak naturally to evaluate sync')
        setSyncScore(null)
      } else {
        const score = Math.round(Math.max(5, Math.min(96, ((r + 0.3) / 1.0) * 100)))
        setSyncScore(score)
        if (avgAudio > 0.18 && avgMouth < 0.12) {
          setSyncStatus('Possible mismatch: audio active with minimal mouth movement')
        } else if (r >= 0.3) {
          setSyncStatus('Consistent rolling synchronization')
        } else if (r >= 0.05) {
          setSyncStatus('Moderate / borderline timing variance')
        } else {
          setSyncStatus('Low correlation — check lighting, framing, or delay')
        }
      }
    }
  }, [computeLocalMotionProxy, detectionMode, drawLandmarks])

  const startDetection = useCallback(async () => {
    setErrorMessage('')
    setCameraStatus('requesting')
    setMicStatus('requesting')
    bufferRef.current = []
    activeVoiceSamplesRef.current = []
    sessionStartRef.current = Date.now()
    setElapsedSec(0)
    setVoiceStats(evaluateVoiceDynamics([]))
    setVoiceMetrics({ rms: 0, zcr: 0, centroidHz: 0, flatness: 0 })
    tickRef.current = 0
    setTimeline([])
    setSyncScore(null)
    setCorrelation(null)

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraStatus('error')
      setMicStatus('error')
      setErrorMessage('Browser MediaDevices API is not supported in this environment. Use Chrome, Edge, or Firefox on localhost/HTTPS.')
      return
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' },
        audio: { echoCancellation: true, noiseSuppression: true },
      })
      streamRef.current = stream
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        await videoRef.current.play()
      }
      setCameraStatus('active')
      setMicStatus('active')

      // Set up Web Audio API analyser
      const AudioCtx = window.AudioContext || window.webkitAudioContext
      const audioCtx = new AudioCtx()
      audioCtxRef.current = audioCtx
      const source = audioCtx.createMediaStreamSource(stream)
      const analyser = audioCtx.createAnalyser()
      analyser.fftSize = 512
      source.connect(analyser)
      analyserRef.current = analyser
      freqDataRef.current = new Uint8Array(analyser.frequencyBinCount)
      timeDataRef.current = new Uint8Array(analyser.fftSize)

      runningRef.current = true
      setIsRunning(true)
      setSyncStatus('Collecting initial rolling window...')
      timerRef.current = setInterval(sampleStep, 220)
      startSpeechRecognition()
    } catch (err) {
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        setCameraStatus('denied')
        setMicStatus('denied')
        setErrorMessage('Camera or microphone permission was denied. Please allow access in your browser address bar and try again.')
      } else if (err.name === 'NotFoundError') {
        setCameraStatus('error')
        setMicStatus('error')
        setErrorMessage('No webcam or microphone device was detected on this system.')
      } else {
        setCameraStatus('error')
        setMicStatus('error')
        setErrorMessage(`Unable to start live capture: ${err.message || err.name}`)
      }
    }
  }, [sampleStep])

  const styleStats = useMemo(
    () => analyzeTranscriptStyle(transcriptEntries, interimTranscript, elapsedSec),
    [transcriptEntries, interimTranscript, elapsedSec]
  )

  const liveScreening = useMemo(
    () =>
      evaluateLiveScreening({
        faceDetected,
        syncScore,
        correlation,
        voiceStats,
        styleStats,
      }),
    [faceDetected, syncScore, correlation, voiceStats, styleStats]
  )

  useEffect(() => {
    return () => {
      stopDetection()
    }
  }, [stopDetection])

  return {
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
  }
}
