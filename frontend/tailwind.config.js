/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // Bespoke warm graphite + bone + muted brass forensic palette
        void: '#10100e',
        navy: {
          950: '#131311',
          900: '#181815',
          850: '#1f1f1b',
          800: '#272621',
          700: '#35342d',
        },
        brass: {
          300: '#dfb979',
          400: '#c89b52',
          500: '#b38640',
          600: '#946d31',
        },
        sage: {
          300: '#8fb8a0',
          400: '#6f9e83',
          500: '#558268',
        },
        rust: {
          300: '#d88278',
          400: '#c45f55',
          500: '#a84a41',
        },
        bone: {
          100: '#eceae4',
          200: '#d3d0c7',
          300: '#a8a499',
          400: '#78746a',
        },
        cyber: {
          blue: '#b38640',
          electric: '#c89b52',
          cyan: '#c89b52',
          glow: '#6f9e83',
          purple: '#78746a',
          violet: '#a8a499',
          emerald: '#6f9e83',
          amber: '#c89b52',
          rose: '#c45f55',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['"Space Grotesk"', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      boxShadow: {
        'glow-cyan': '0 1px 0 0 rgba(200, 155, 82, 0.08), 0 8px 24px -14px rgba(0, 0, 0, 0.7)',
        'glow-blue': '0 8px 24px -14px rgba(0, 0, 0, 0.7)',
        'glow-purple': '0 8px 24px -14px rgba(0, 0, 0, 0.7)',
        'glass': '0 1px 0 0 rgba(236, 234, 228, 0.03) inset, 0 10px 28px -18px rgba(0, 0, 0, 0.72)',
      },
    },
  },
  plugins: [],
}
