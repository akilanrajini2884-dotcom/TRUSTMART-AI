/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#F0FDF4',
          100: '#E6F7EC',
          200: '#C6F0D6',
          400: '#4ADE80',
          500: '#22C55E',
          600: '#16A34A',
          700: '#15803D',
          800: '#166534',
        },
        mint: {
          wash: '#F6FBF8',
          surface: '#F4F9F6',
          border: '#E2EFE7',
          badge: '#E6F7EC',
          studio: '#F1F7F4',
        },
        cyber: {
          bg: '#FFFFFF',
          surface: '#F4F9F6',
          panel: '#FFFFFF',
          border: '#E2EFE7',
        },
        trust: {
          emerald: '#16A34A',
          'emerald-bright': '#22C55E',
          cyan: '#0EA5E9',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      boxShadow: {
        soft: '0 2px 10px rgba(15, 23, 42, 0.04)',
        elevated: '0 14px 40px -12px rgba(22, 163, 74, 0.14), 0 4px 16px rgba(15, 23, 42, 0.05)',
        'glow-emerald': '0 10px 26px -6px rgba(22, 163, 74, 0.35)',
        'glow-cyan': '0 10px 26px -6px rgba(14, 165, 233, 0.25)',
        glass: '0 12px 34px -8px rgba(15, 23, 42, 0.08)',
      },
    },
  },
  plugins: [],
};
