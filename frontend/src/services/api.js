const API_BASE = import.meta.env.VITE_API_BASE_URL || ''

async function parseResponse(res) {
  const contentType = res.headers.get('content-type') || ''
  if (!res.ok) {
    let message = `Request failed (${res.status})`
    try {
      if (contentType.includes('application/json')) {
        const data = await res.json()
        message = data.detail || data.message || message
      } else {
        const txt = await res.text()
        if (txt) message = txt.slice(0, 240)
      }
    } catch {
      // keep default error message
    }
    throw new Error(message)
  }
  return contentType.includes('application/json') ? res.json() : res
}

export async function checkHealth() {
  const res = await fetch(`${API_BASE}/api/health`)
  return parseResponse(res)
}

export function analyzeVideo(file, onUploadProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', `${API_BASE}/api/analyze-video`)
    xhr.responseType = 'json'

    if (onUploadProgress && xhr.upload) {
      xhr.upload.onprogress = (evt) => {
        if (evt.lengthComputable) {
          onUploadProgress(Math.round((evt.loaded / evt.total) * 100))
        }
      }
    }

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(xhr.response)
      } else {
        const detail = xhr.response?.detail || `Analysis failed (HTTP ${xhr.status})`
        reject(new Error(detail))
      }
    }

    xhr.onerror = () => {
      reject(new Error('Network error: could not reach DeepTrace AI backend on port 8000.'))
    }

    const form = new FormData()
    form.append('file', file)
    xhr.send(form)
  })
}

export async function analyzeAudio(file) {
  const form = new FormData()
  form.append('file', file)
  const res = await fetch(`${API_BASE}/api/analyze-audio`, { method: 'POST', body: form })
  return parseResponse(res)
}

export async function detectLipsync(file) {
  const form = new FormData()
  form.append('file', file)
  const res = await fetch(`${API_BASE}/api/detect-lipsync`, { method: 'POST', body: form })
  return parseResponse(res)
}

export async function analyzeLiveFrame(blob) {
  const form = new FormData()
  form.append('file', blob, 'frame.jpg')
  const res = await fetch(`${API_BASE}/api/analyze-live-frame`, { method: 'POST', body: form })
  return parseResponse(res)
}

export async function getHistory() {
  const res = await fetch(`${API_BASE}/api/history`)
  return parseResponse(res)
}

export async function getAnalysisById(analysisId) {
  const res = await fetch(`${API_BASE}/api/history/${encodeURIComponent(analysisId)}`)
  return parseResponse(res)
}

export async function deleteAnalysis(analysisId) {
  const res = await fetch(`${API_BASE}/api/history/${encodeURIComponent(analysisId)}`, {
    method: 'DELETE',
  })
  return parseResponse(res)
}

export async function getDemoFiles() {
  const res = await fetch(`${API_BASE}/api/demo-files`)
  return parseResponse(res)
}

export async function analyzeDemoFile(kind, filename) {
  const res = await fetch(
    `${API_BASE}/api/analyze-demo/${encodeURIComponent(kind)}/${encodeURIComponent(filename)}`,
    { method: 'POST' }
  )
  return parseResponse(res)
}

export async function saveLiveSession(payload) {
  const res = await fetch(`${API_BASE}/api/save-live-session`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  return parseResponse(res)
}

export async function downloadReportPdf(analysisId, filename = 'analysis') {
  const res = await fetch(`${API_BASE}/api/report/${encodeURIComponent(analysisId)}`)
  if (!res.ok) {
    let msg = `Failed to download report (${res.status})`
    try {
      const data = await res.json()
      msg = data.detail || msg
    } catch {
      // ignore
    }
    throw new Error(msg)
  }
  const blob = await res.blob()
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  const stem = filename.replace(/\.[^/.]+$/, '').replace(/\s+/g, '_')
  link.href = url
  link.download = `DeepTrace_Report_${stem}.pdf`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}
