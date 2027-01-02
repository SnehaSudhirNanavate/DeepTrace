import React from 'react'

export default function Logo({ size = 32, showText = true, subtitle = false, className = '' }) {
  return (
    <div className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <div className="relative flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
        <svg viewBox="0 0 40 40" width={size} height={size} fill="none" xmlns="http://www.w3.org/2000/svg">
          <rect width="40" height="40" rx="9" fill="#0f172a" />
          <path
            d="M9.5 14.5V10.5C9.5 9.95 9.95 9.5 10.5 9.5H14.5M25.5 9.5H29.5C30.05 9.5 30.5 9.95 30.5 10.5V14.5M30.5 25.5V29.5C30.5 30.05 30.05 30.5 29.5 30.5H25.5M14.5 30.5H10.5C9.95 30.5 9.5 30.05 9.5 29.5V25.5"
            stroke="#2dd4bf"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <path
            d="M12.5 20H16L18.2 14.2L21.6 25.8L23.9 20H27.5"
            stroke="#ffffff"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>

      {showText && (
        <div className="leading-none">
          <div className="font-semibold tracking-tight text-slate-900 text-[16px] flex items-center gap-1.5">
            <span>DeepTrace</span>
            <span className="text-[10px] font-medium uppercase tracking-wider px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-600">
              Lab
            </span>
          </div>
          {subtitle && (
            <div className="text-[10px] font-medium text-slate-500 tracking-wide mt-1">
              Media Verification
            </div>
          )}
        </div>
      )}
    </div>
  )
}
