import React, { useState } from 'react'
import { Download, Loader2 } from 'lucide-react'
import { downloadReportPdf } from '../services/api'

export default function ReportButton({ analysisId, filename, variant = 'primary', className = '' }) {
  const [loading, setLoading] = useState(false)
  const [err, setErr] = useState('')

  const handleDownload = async (e) => {
    e.stopPropagation()
    if (!analysisId || loading) return
    setLoading(true)
    setErr('')
    try {
      await downloadReportPdf(analysisId, filename || 'analysis')
    } catch (error) {
      setErr(error.message || 'Download failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="inline-flex flex-col items-start">
      <button
        onClick={handleDownload}
        disabled={loading || !analysisId}
        className={`${variant === 'secondary' ? 'btn-secondary' : 'btn-primary'} ${className}`}
      >
        {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
        {loading ? 'Generating PDF...' : 'Download PDF Report'}
      </button>
      {err && <span className="text-[11px] text-rose-400 mt-1">{err}</span>}
    </div>
  )
}
