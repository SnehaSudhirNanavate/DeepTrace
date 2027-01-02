import React from 'react'

export default function Logo({ size = 34, showText = true, subtitle = false, className = '' }) {
  return (
    <div className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <div className="relative flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
        <svg viewBox="0 0 40 40" width={size} height={size} fill="none" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <linearGradient id="dtLogoGrad" x1="8" y1="8" x2="32" y2="32" gradientUnits="userSpaceOnUse">
              <stop stopColor="#22d3ee" />
              <stop offset="0.55" stopColor="#38bdf8" />
              <stop offset="1" stopColor="#a78bfa" />
            </linearGradient>
          </defs>
          <rect width="40" height="40" rx="9" fill="#060b19" />
          <rect x="0.75" y="0.75" width="38.5" height="38.5" rx="8.25" stroke="url(#dtLogoGrad)" strokeOpacity="0.45" strokeWidth="1.25" />
          <path
            d="M9.5 14.5V10.5C9.5 9.95 9.95 9.5 10.5 9.5H14.5M25.5 9.5H29.5C30.05 9.5 30.5 9.95 30.5 10.5V14.5M30.5 25.5V29.5C30.5 30.05 30.05 30.5 29.5 30.5H25.5M14.5 30.5H10.5C9.95 30.5 9.5 30.05 9.5 29.5V25.5"
            stroke="#22d3ee"
            strokeWidth="1.75"
            strokeLinecap="round"
          />
          <path
            d="M12.5 20H16L18.2 14.2L21.6 25.8L23.9 20H27.5"
            stroke="#a78bfa"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="20" cy="20" r="1.5" fill="#22d3ee" />
        </svg>
      </div>

      {showText && (
        <div className="leading-none">
          <div className="font-display font-bold tracking-wider text-white text-[15px] flex items-center gap-1.5">
            <span>DEEPTRACE</span>
            <span className="text-gradient">AI</span>
          </div>
          {subtitle && (
            <div className="text-[9px] font-mono text-cyan-300/80 tracking-[0.18em] uppercase mt-1">
              Forensic Platform
            </div>
          )}
        </div>
      )}
    </div>
  )
}
