// Transparent, rule-based linguistic & acoustic screening helpers.
// NOTE: These are lightweight statistical heuristics for live screening—
// NOT a trained neural AI-voice anti-spoofing model or LLM detector.

const FILLER_WORDS = new Set([
  'um', 'uh', 'uhh', 'erm', 'hmm', 'like', 'basically', 'literally',
  'actually', 'honestly', 'anyway', 'right', 'okay', 'ok', 'yeah', 'yep', 'nah',
  'well', 'so', 'kinda', 'sorta', 'gonna', 'wanna', 'gotta',
])

const FORMAL_SCRIPTED_PHRASES = [
  'furthermore',
  'moreover',
  'additionally',
  'consequently',
  'in conclusion',
  'it is important to note',
  'it is worth noting',
  'on the other hand',
  'in summary',
  'as a result',
  'plays a crucial role',
  'comprehensive overview',
  'delve into',
  'leverage',
  'seamless',
  'robust solution',
  'multifaceted',
  'ever-evolving',
]

/**
 * Estimates subword tokens (similar to ~4 chars/token English heuristic)
 * and tags each word for live visual inspection.
 */
export function tokenizeText(text) {
  const cleaned = (text || '').trim()
  if (!cleaned) return []
  const rawWords = cleaned.match(/[A-Za-z0-9'’-]+/g) || []
  return rawWords.map((raw, idx) => {
    const lower = raw.toLowerCase().replace(/^['’]+|['’]+$/g, '')
    const isNumber = /^\d+$/.test(lower)
    const isFiller = FILLER_WORDS.has(lower)
    const isFormal = FORMAL_SCRIPTED_PHRASES.some((p) => p === lower)
    // Approximate BPE subword splits (longer words ~4 chars per token)
    const estTokens = Math.max(1, Math.ceil(lower.length / 4))
    let role = 'word'
    if (isFiller) role = 'filler'
    else if (isFormal) role = 'formal'
    else if (isNumber) role = 'number'
    return {
      id: `${idx}-${lower}`,
      text: raw,
      normalized: lower,
      role,
      estTokens,
    }
  })
}

export function analyzeTranscriptStyle(entries = [], interimText = '', elapsedSec = 0) {
  const allSentences = [
    ...entries.map((e) => e.text || ''),
    ...(interimText && interimText.trim() ? [interimText.trim()] : []),
  ].filter(Boolean)

  const combinedText = allSentences.join(' ').trim()
  const tokens = tokenizeText(combinedText)
  const wordCount = tokens.length
  const estimatedTokens = tokens.reduce((sum, t) => sum + t.estTokens, 0)
  const uniqueWords = new Set(tokens.map((t) => t.normalized)).size
  const lexicalDiversity = wordCount > 0 ? uniqueWords / wordCount : 0
  const fillerCount = tokens.filter((t) => t.role === 'filler').length

  const lowerCombined = combinedText.toLowerCase()
  const formalPhraseHits = FORMAL_SCRIPTED_PHRASES.filter((phrase) =>
    lowerCombined.includes(phrase)
  )

  // Sentence-length stats & burstiness (standard deviation)
  const sentenceLengths = allSentences.map((s) => tokenizeText(s).length).filter((n) => n > 0)
  const sentenceCount = sentenceLengths.length
  const avgSentenceWords =
    sentenceCount > 0 ? sentenceLengths.reduce((a, b) => a + b, 0) / sentenceCount : 0
  let burstiness = 0
  if (sentenceCount >= 2) {
    const variance =
      sentenceLengths.reduce((sum, len) => sum + Math.pow(len - avgSentenceWords, 2), 0) /
      sentenceCount
    burstiness = Math.sqrt(variance)
  }

  const wpm = elapsedSec >= 4 && wordCount > 0 ? Math.round((wordCount / elapsedSec) * 60) : null

  // Compute transparent phrasing indicator score (higher = more conversational/spontaneous cues)
  let styleScore = null
  let styleLabel = 'Waiting for speech...'
  const humanSignals = []
  const scriptedSignals = []

  if (wordCount >= 8) {
    let score = 62
    if (fillerCount > 0) {
      score += Math.min(18, fillerCount * 6)
      humanSignals.push(`Natural filler word(s) detected (${fillerCount}).`)
    }
    if (burstiness >= 3.0 && sentenceCount >= 2) {
      score += 12
      humanSignals.push(`Varied sentence rhythm (burstiness σ=${burstiness.toFixed(1)} words).`)
    } else if (sentenceCount >= 3 && burstiness < 1.5) {
      score -= 14
      scriptedSignals.push(`Uniform sentence lengths (σ=${burstiness.toFixed(1)} words) — can occur in scripted/generated text.`)
    }
    if (lexicalDiversity >= 0.72 && wordCount >= 12) {
      score += 8
      humanSignals.push(`High lexical variety (${Math.round(lexicalDiversity * 100)}% unique words).`)
    } else if (lexicalDiversity < 0.45 && wordCount >= 18) {
      score -= 10
      scriptedSignals.push(`Repetitive vocabulary (${Math.round(lexicalDiversity * 100)}% unique words).`)
    }
    if (formalPhraseHits.length > 0) {
      score -= Math.min(24, formalPhraseHits.length * 10)
      scriptedSignals.push(`Formal/scripted phrase(s): ${formalPhraseHits.slice(0, 3).join(', ')}.`)
    }
    if (wpm !== null && wpm >= 95 && wpm <= 185) {
      score += 4
      humanSignals.push(`Conversational speaking pace (${wpm} WPM).`)
    } else if (wpm !== null && (wpm > 220 || (wpm < 65 && wordCount >= 12))) {
      score -= 8
      scriptedSignals.push(`Unusual speaking pace (${wpm} WPM).`)
    }

    styleScore = Math.round(Math.max(10, Math.min(96, score)))
    if (styleScore >= 68) styleLabel = 'Conversational / Spontaneous cues'
    else if (styleScore >= 48) styleLabel = 'Neutral / Mixed phrasing'
    else styleLabel = 'Scripted / Formal phrasing cues'
  }

  return {
    sentenceCount,
    wordCount,
    estimatedTokens,
    uniqueWords,
    lexicalDiversity,
    fillerCount,
    formalPhraseHits,
    avgSentenceWords: Number(avgSentenceWords.toFixed(1)),
    burstiness: Number(burstiness.toFixed(2)),
    wpm,
    recentTokens: tokens.slice(-28),
    styleScore,
    styleLabel,
    humanSignals,
    scriptedSignals,
  }
}

/**
 * Computes real-time acoustic features from Web Audio AnalyserNode arrays.
 */
export function computeAudioVoiceMetrics(freqBytes, timeBytes, sampleRate = 48000) {
  if (!freqBytes || !timeBytes || freqBytes.length === 0) {
    return { rms: 0, zcr: 0, centroidHz: 0, flatness: 0 }
  }

  // RMS & Zero-Crossing Rate from time domain
  let sq = 0
  let crossings = 0
  let prev = (timeBytes[0] - 128) / 128
  for (let i = 0; i < timeBytes.length; i++) {
    const v = (timeBytes[i] - 128) / 128
    sq += v * v
    if ((v >= 0 && prev < 0) || (v < 0 && prev >= 0)) crossings++
    prev = v
  }
  const rms = Math.sqrt(sq / timeBytes.length)
  const zcr = crossings / timeBytes.length

  // Spectral Centroid & Spectral Flatness (Wiener entropy) from frequency domain
  const nyquist = sampleRate / 2
  const binHz = nyquist / freqBytes.length
  let weightedSum = 0
  let magSum = 0
  let logSum = 0
  let validBins = 0

  for (let i = 1; i < freqBytes.length; i++) {
    const mag = freqBytes[i] / 255
    if (mag > 0.001) {
      weightedSum += i * binHz * mag
      magSum += mag
      logSum += Math.log(mag + 1e-6)
      validBins++
    }
  }
  const centroidHz = magSum > 1e-5 ? weightedSum / magSum : 0
  const geoMean = validBins > 0 ? Math.exp(logSum / validBins) : 0
  const arithMean = validBins > 0 ? magSum / validBins : 0
  const flatness = arithMean > 1e-5 ? Math.min(1, geoMean / arithMean) : 0

  return {
    rms: Number(rms.toFixed(4)),
    zcr: Number(zcr.toFixed(4)),
    centroidHz: Math.round(centroidHz),
    flatness: Number(flatness.toFixed(4)),
  }
}

/**
 * Evaluates a transparent acoustic voice-dynamics proxy from active-speech frames.
 * Natural human speech varies pitch/centroid & RMS; overly steady/flat signals can indicate
 * compression, synthetic TTS, or playback through speakers.
 */
export function evaluateVoiceDynamics(activeSamples = []) {
  if (activeSamples.length < 8) {
    return {
      score: null,
      label: 'Speak more to evaluate...',
      meanCentroidHz: null,
      centroidStdHz: null,
      meanFlatness: null,
      rmsCv: null,
      notes: [],
    }
  }

  const mean = (arr) => arr.reduce((a, b) => a + b, 0) / arr.length
  const std = (arr, m) => Math.sqrt(arr.reduce((s, x) => s + Math.pow(x - m, 2), 0) / arr.length)

  const centroids = activeSamples.map((s) => s.centroidHz)
  const flatnesses = activeSamples.map((s) => s.flatness)
  const rmsVals = activeSamples.map((s) => s.rms)

  const meanCentroid = mean(centroids)
  const stdCentroid = std(centroids, meanCentroid)
  const meanFlatness = mean(flatnesses)
  const meanRms = mean(rmsVals)
  const rmsCv = meanRms > 1e-4 ? std(rmsVals, meanRms) / meanRms : 0

  let score = 68
  const notes = []

  // Healthy natural speech variation
  if (stdCentroid >= 220) {
    score += 12
    notes.push(`Natural spectral pitch/tone variation (σ=${Math.round(stdCentroid)} Hz).`)
  } else if (stdCentroid < 95) {
    score -= 22
    notes.push(`Unusually steady spectral tone (σ=${Math.round(stdCentroid)} Hz) — possible synthetic/TTS or flat playback.`)
  }

  if (rmsCv >= 0.35) {
    score += 10
    notes.push(`Healthy vocal energy dynamics (CV=${rmsCv.toFixed(2)}).`)
  } else if (rmsCv < 0.16) {
    score -= 18
    notes.push(`Low vocal loudness variance (CV=${rmsCv.toFixed(2)}) — overly uniform amplitude.`)
  }

  if (meanFlatness >= 0.08 && meanFlatness <= 0.45) {
    score += 5
  } else if (meanFlatness > 0.62) {
    score -= 14
    notes.push(`High spectral flatness (${meanFlatness.toFixed(2)}) — noisy or buzz-like texture.`)
  }

  score = Math.round(Math.max(10, Math.min(96, score)))
  const label =
    score >= 68
      ? 'Natural voice dynamics'
      : score >= 48
      ? 'Mixed / compressed signal'
      : 'Flat / synthetic-like cues'

  return {
    score,
    label,
    meanCentroidHz: Math.round(meanCentroid),
    centroidStdHz: Math.round(stdCentroid),
    meanFlatness: Number(meanFlatness.toFixed(3)),
    rmsCv: Number(rmsCv.toFixed(2)),
    notes,
  }
}

export function evaluateLiveScreening({ faceDetected, syncScore, correlation, voiceStats, styleStats }) {
  const parts = []
  const reasons = []

  if (syncScore !== null && syncScore !== undefined) {
    parts.push({ score: syncScore, weight: 0.45 })
    if (syncScore >= 68) {
      reasons.push(`Lip-sync aligned (${syncScore}%, r=${correlation?.toFixed(2) ?? '0.00'}).`)
    } else if (syncScore < 48) {
      reasons.push(`Weak lip-sync alignment (${syncScore}%, r=${correlation?.toFixed(2) ?? '0.00'}).`)
    }
  }
  if (voiceStats?.score !== null && voiceStats?.score !== undefined) {
    parts.push({ score: voiceStats.score, weight: 0.35 })
    reasons.push(`Voice signal: ${voiceStats.label.toLowerCase()} (${voiceStats.score}%).`)
  }
  if (styleStats?.styleScore !== null && styleStats?.styleScore !== undefined) {
    parts.push({ score: styleStats.styleScore, weight: 0.2 })
    reasons.push(`Phrasing: ${styleStats.styleLabel.toLowerCase()} (${styleStats.styleScore}%).`)
  }

  if (parts.length === 0) {
    return {
      verdict: 'INCONCLUSIVE',
      compositeScore: null,
      reasons: ['Speak naturally while facing the camera to collect lip-sync, voice, and phrasing indicators.'],
    }
  }

  const totalWeight = parts.reduce((s, p) => s + p.weight, 0)
  const composite = Math.round(parts.reduce((s, p) => s + p.score * p.weight, 0) / totalWeight)

  let verdict = 'INCONCLUSIVE'
  if (
    (syncScore !== null && syncScore < 42) ||
    (voiceStats?.score !== null && voiceStats.score < 45) ||
    composite < 48
  ) {
    verdict = 'SUSPICIOUS / POTENTIAL ANOMALY'
  } else if (
    faceDetected &&
    composite >= 66 &&
    (syncScore === null || syncScore >= 58) &&
    (voiceStats?.score === null || voiceStats.score >= 58)
  ) {
    verdict = 'LIKELY AUTHENTIC'
  }

  return {
    verdict,
    compositeScore: composite,
    reasons,
  }
}
