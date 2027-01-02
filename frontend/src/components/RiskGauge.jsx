import React from 'react'

export default function RiskGauge({ score = null, classification = 'INCONCLUSIVE', size = 132 }) {
  const stroke = 10
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const clamped = score !== null && score !== undefined ? Math.max(0, Math.min(100, Number(score))) : 0
  const dashOffset = score !== null && score !== undefined ? c - (clamped / 100) * c : c

  let color = '#f59e0b'
  let glow = 'rgba(245, 158, 11, 0.35)'
  let caption = 'INCONCLUSIVE'
  if (classification === 'LIKELY AUTHENTIC') {
    color = '#10b981'
    glow = 'rgba(16, 185, 129, 0.38)'
    caption = 'LOW RISK'
  } else if (classification && classification.includes('SUSPICIOUS')) {
    color = '#f43f5e'
    glow = 'rgba(244, 63, 94, 0.42)'
    caption = 'ELEVATED RISK'
  }

  return (
    <div className="relative inline-flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <defs>
          <filter id="dtGaugeGlow" x="-30%" y="-30%" width="160%" height="160%">
            <feDropShadow dx="0" dy="0" stdDeviation="3.5" floodColor={glow} />
          </filter>
        </defs>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="rgba(148, 163, 184, 0.16)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={dashOffset}
          filter="url(#dtGaugeGlow)"
          style={{ transition: 'stroke-dashoffset 0.7s ease' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-2xl font-display font-bold text-white leading-none">
          {score !== null && score !== undefined ? `${Math.round(clamped)}` : '—'}
        </span>
        <span className="text-[9px] font-mono uppercase tracking-widest mt-1" style={{ color }}>
          {score !== null && score !== undefined ? caption : 'N/A'}
        </span>
      </div>
    </div>
  )
}
