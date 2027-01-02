/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // Dark navy & black forensic platform palette with cyan, electric blue & purple highlights
        void: '#030712',
        navy: {
          950: '#060b19',
          900: '#0b1224',
          850: '#0f1830',
          800: '#152242',
          700: '#1e3058',
        },
        brass: {
          300: '#67e8f9',
          400: '#22d3ee',
          500: '#06b6d4',
          600: '#0284c7',
        },
        sage: {
          300: '#6ee7b7',
          400: '#34d399',
          500: '#10b981',
        },
        rust: {
          300: '#fda4af',
          400: '#fb7185',
          500: '#f43f5e',
        },
        bone: {
          100: '#f1f5f9',
          200: '#cbd5e1',
          300: '#94a3b8',
          400: '#64748b',
        },
        cyber: {
          blue: '#2563eb',
          electric: '#38bdf8',
          cyan: '#06b6d4',
          glow: '#22d3ee',
          purple: '#8b5cf6',
          violet: '#a78bfa',
          emerald: '#10b981',
          amber: '#f59e0b',
          rose: '#f43f5e',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['"Space Grotesk"', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      boxShadow: {
        'glow-cyan': '0 0 22px -6px rgba(34, 211, 238, 0.4)',
        'glow-blue': '0 0 24px -6px rgba(37, 99, 235, 0.45)',
        'glow-purple': '0 0 24px -6px rgba(139, 92, 246, 0.4)',
        'glass': '0 1px 0 0 rgba(255, 255, 255, 0.04) inset, 0 12px 32px -12px rgba(2, 6, 23, 0.85)',
      },
    },
  },
  plugins: [],
}
