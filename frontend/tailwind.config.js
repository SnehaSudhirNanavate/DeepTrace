/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // Real-world crisp light enterprise palette (Stripe / Linear / Axon style)
        void: '#f4f6f8',
        navy: {
          950: '#f8fafc',
          900: '#ffffff',
          850: '#f1f5f9',
          800: '#e2e8f0',
          700: '#cbd5e1',
        },
        brass: {
          300: '#0d9488', // crisp teal accent text/icons
          400: '#0f766e', // primary teal accent
          500: '#115e59', // deeper teal hover
          600: '#134e4a',
        },
        sage: {
          300: '#15803d', // strong readable green text on light pills
          400: '#16a34a',
          500: '#15803d',
        },
        rust: {
          300: '#b91c1c', // strong readable crimson text on light pills
          400: '#dc2626',
          500: '#b91c1c',
        },
        bone: {
          100: '#0f172a', // primary dark slate ink
          200: '#334155', // body slate ink
          300: '#475569', // secondary ink
          400: '#64748b', // muted caption ink
        },
        cyber: {
          blue: '#0f172a',
          electric: '#0f766e',
          cyan: '#0f766e',
          glow: '#15803d',
          purple: '#475569',
          violet: '#64748b',
          emerald: '#15803d',
          amber: '#b45309',
          rose: '#b91c1c',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        display: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      boxShadow: {
        'glow-cyan': '0 1px 2px rgba(15, 23, 42, 0.06)',
        'glow-blue': '0 1px 2px rgba(15, 23, 42, 0.06)',
        'glow-purple': '0 1px 2px rgba(15, 23, 42, 0.06)',
        'glass': '0 1px 2px rgba(15, 23, 42, 0.05), 0 1px 3px rgba(15, 23, 42, 0.04)',
      },
    },
  },
  plugins: [],
}
