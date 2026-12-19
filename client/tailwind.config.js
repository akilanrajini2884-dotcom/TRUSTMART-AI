/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#EFF6FF',
          100: '#DBEAFE',
          200: '#BFDBFE',
          400: '#60A5FA',
          500: '#3B82F6',
          600: '#2563EB',
          700: '#1D4ED8',
          800: '#1E40AF',
        },
        cobalt: {
          50: '#EFF6FF',
          100: '#DBEAFE',
          200: '#BFDBFE',
          400: '#60A5FA',
          500: '#3B82F6',
          600: '#2563EB',
          700: '#1D4ED8',
        },
        cyanGlow: {
          50: '#ECFEFF',
          100: '#CFFAFE',
          400: '#22D3EE',
          500: '#06B6D4',
        },
        obsidian: {
          950: '#070B14',
          900: '#0F172A',
          800: '#1E293B',
        },
        pearl: {
          canvas: '#F8FAFC',
          studio: '#EEF2F7',
          border: '#E2E8F0',
        },
        trust: {
          emerald: '#10B981',
          amber: '#F59E0B',
          crimson: '#EF4444',
          cobalt: '#2563EB',
          cyan: '#06B6D4',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      boxShadow: {
        soft: '0 2px 10px rgba(15, 23, 42, 0.04)',
        elevated: '0 10px 35px -15px rgba(15, 23, 42, 0.08), 0 4px 14px -6px rgba(37, 99, 235, 0.06)',
        'glow-cobalt': '0 10px 26px -8px rgba(37, 99, 235, 0.4)',
        'glow-cyan': '0 10px 26px -8px rgba(6, 182, 212, 0.35)',
        'glow-emerald': '0 10px 24px -8px rgba(16, 185, 129, 0.38)',
        glass: '0 12px 34px -8px rgba(15, 23, 42, 0.08)',
      },
    },
  },
  plugins: [],
};
