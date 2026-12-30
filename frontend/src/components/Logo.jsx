import React from 'react'

export default function Logo({ size = 34, showText = true, subtitle = false, className = '' }) {
  return (
    <div className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <div className="relative flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
        <svg viewBox="0 0 40 40" width={size} height={size} fill="none" xmlns="http://www.w3.org/2000/svg">
          <rect width="40" height="40" rx="8" fill="#181815" />
          <rect x="0.75" y="0.75" width="38.5" height="38.5" rx="7.25" stroke="#313029" strokeWidth="1.25" />
          <path
            d="M9.5 14.5V10.5C9.5 9.95 9.95 9.5 10.5 9.5H14.5M25.5 9.5H29.5C30.05 9.5 30.5 9.95 30.5 10.5V14.5M30.5 25.5V29.5C30.5 30.05 30.05 30.5 29.5 30.5H25.5M14.5 30.5H10.5C9.95 30.5 9.5 30.05 9.5 29.5V25.5"
            stroke="#c89b52"
            strokeWidth="1.75"
            strokeLinecap="round"
          />
          <path
            d="M12.5 20H16L18.2 14.2L21.6 25.8L23.9 20H27.5"
            stroke="#eceae4"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="20" cy="20" r="1.4" fill="#c89b52" />
        </svg>
      </div>

      {showText && (
        <div className="leading-none">
          <div className="font-display font-semibold tracking-tight text-bone-100 text-[16px] flex items-center gap-1.5">
            <span>DeepTrace</span>
            <span className="text-[10px] font-mono font-medium uppercase tracking-wider px-1.5 py-0.5 rounded bg-navy-800 border border-[#3a3830] text-brass-400">
              Lab
            </span>
          </div>
          {subtitle && (
            <div className="text-[10px] font-mono text-bone-400 tracking-wider uppercase mt-1">
              Media Forensics
            </div>
          )}
        </div>
      )}
    </div>
  )
}
