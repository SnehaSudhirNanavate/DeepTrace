export function formatBytes(bytes) {
  if (!bytes || bytes <= 0) return '0 B'
  const k = 1024
  const sizes = ['B', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return `${(bytes / Math.pow(k, i)).toFixed(i === 0 ? 0 : 2)} ${sizes[i]}`
}

export function formatDuration(seconds) {
  if (seconds === null || seconds === undefined || Number.isNaN(Number(seconds))) return 'N/A'
  const s = Math.max(0, Number(seconds))
  const mins = Math.floor(s / 60)
  const secs = Math.floor(s % 60)
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
}

export function formatDateTime(iso) {
  if (!iso) return 'N/A'
  try {
    const d = new Date(iso)
    return d.toLocaleString(undefined, {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return String(iso).slice(0, 16)
  }
}

export function formatScore(value, suffix = '%') {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return 'NOT AVAILABLE'
  }
  return `${Number(value).toFixed(1)}${suffix}`
}

export function getClassificationMeta(classification) {
  if (classification === 'LIKELY AUTHENTIC') {
    return {
      label: 'LIKELY AUTHENTIC',
      shortLabel: 'Likely Authentic',
      color: 'text-emerald-300',
      border: 'border-emerald-400/35',
      bg: 'bg-emerald-500/10',
      bar: 'bg-emerald-400',
      hex: '#10b981',
    }
  }
  if (classification && classification.includes('SUSPICIOUS')) {
    return {
      label: 'SUSPICIOUS / POTENTIALLY MANIPULATED',
      shortLabel: 'Suspicious',
      color: 'text-rose-300',
      border: 'border-rose-400/35',
      bg: 'bg-rose-500/10',
      bar: 'bg-rose-400',
      hex: '#f43f5e',
    }
  }
  return {
    label: 'INCONCLUSIVE',
    shortLabel: 'Inconclusive',
    color: 'text-amber-300',
    border: 'border-amber-400/35',
    bg: 'bg-amber-500/10',
    bar: 'bg-amber-400',
    hex: '#22d3ee',
  }
}

export function getScoreColor(score) {
  if (score === null || score === undefined) return 'text-slate-400'
  if (score >= 70) return 'text-emerald-300'
  if (score >= 52) return 'text-amber-300'
  return 'text-rose-300'
}

export function getScoreBarColor(score) {
  if (score === null || score === undefined) return 'bg-slate-700'
  if (score >= 70) return 'from-emerald-500 to-cyan-400'
  if (score >= 52) return 'from-amber-500 to-yellow-400'
  return 'from-rose-500 to-orange-400'
}

export function pearsonCorrelation(xs, ys) {
  const n = Math.min(xs.length, ys.length)
  if (n < 6) return 0
  let sumX = 0
  let sumY = 0
  for (let i = 0; i < n; i++) {
    sumX += xs[i]
    sumY += ys[i]
  }
  const meanX = sumX / n
  const meanY = sumY / n
  let num = 0
  let denX = 0
  let denY = 0
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - meanX
    const dy = ys[i] - meanY
    num += dx * dy
    denX += dx * dx
    denY += dy * dy
  }
  const den = Math.sqrt(denX * denY)
  if (den < 1e-6) return 0
  return Math.max(-1, Math.min(1, num / den))
}
