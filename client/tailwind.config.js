/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        limeAccent: {
          50: '#F7FEE7',
          100: '#ECFCCB',
          200: '#D9F99D',
          300: '#BEF264',
          400: '#A3E635',
          500: '#84CC16',
          600: '#65A30D',
          bright: '#C4F936',
        },
        charcoal: {
          950: '#0B0F14',
          900: '#111827',
          850: '#131A22',
          800: '#1E293B',
          700: '#334155',
        },
        pearl: {
          canvas: '#F9FAFB',
          studio: '#F1F5F9',
          border: '#E2E8F0',
        },
        trust: {
          emerald: '#10B981',
          amber: '#F59E0B',
          crimson: '#EF4444',
          lime: '#A3E635',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      boxShadow: {
        soft: '0 2px 10px rgba(15, 23, 42, 0.04)',
        elevated: '0 14px 40px -14px rgba(15, 23, 42, 0.08)',
        'glow-lime': '0 10px 28px -6px rgba(132, 204, 22, 0.55)',
        'glow-lime-sm': '0 8px 22px -6px rgba(163, 230, 53, 0.55)',
        dock: '0 8px 30px rgba(15, 23, 42, 0.06)',
      },
    },
  },
  plugins: [],
};
