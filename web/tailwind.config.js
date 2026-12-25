/** @type {import('tailwindcss').Config} */
const lemonPreset = require('@lemon/themes/tailwind');

module.exports = {
  presets: [lemonPreset.default ?? lemonPreset],
  content: [
    './src/**/*.{html,ts}',
    '../../lemon-universal/packages/universe-ui/src/**/*.{html,ts}',
    '../../lemon-globus/packages/globus-angular/src/**/*.{html,ts}',
  ],
  theme: {
    extend: {
      colors: {
        'canvas-cream': '#FEFCE8',
        'canvas-mint': '#F0F9FF',
        'canvas-lavender': '#EDE9FE',
        'pastel-lavender': '#EDE9FE',
        'on-pastel-lavender': '#4C1D95',
        'pastel-mint': '#DCFCE7',
        'on-pastel-mint': '#14532D',
        'pastel-peach': '#FFEDD5',
        'on-pastel-peach': '#7C2D12',
        'pastel-sky': '#E0F2FE',
        'on-pastel-sky': '#0C4A6E',
        'pastel-lemon': '#FEF9C3',
        'on-pastel-lemon': '#713F12',
        'pastel-rose': '#FCE7F3',
        'on-pastel-rose': '#831843',
        'board-ink': '#1D1A24',
        'board-violet': '#630ED4'
      },
      fontFamily: {
        display: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', 'sans-serif'],
        body: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['"Spline Sans Mono"', 'JetBrains Mono', 'monospace']
      },
      boxShadow: {
        glass: '0 10px 28px -6px rgba(99, 14, 212, 0.10), 0 2px 6px -2px rgba(29, 26, 36, 0.06)',
        'glass-hover': '0 18px 40px -10px rgba(99, 14, 212, 0.18), 0 4px 10px -4px rgba(29, 26, 36, 0.08)',
        float: '0 12px 32px -8px rgba(109, 40, 217, 0.16)'
      },
      borderRadius: {
        '4xl': '2rem'
      },
      keyframes: {
        'note-in': {
          '0%': { opacity: '0', transform: 'translate(-50%, -100%) translateY(10px) scale(0.97)' },
          '100%': { opacity: '1', transform: 'translate(-50%, -100%) translateY(0) scale(1)' }
        },
        'float-in': {
          '0%': { opacity: '0', transform: 'translateY(14px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' }
        },
        'pulse-dot': {
          '0%, 100%': { opacity: '0.35', transform: 'scale(0.85)' },
          '50%': { opacity: '1', transform: 'scale(1.15)' }
        },
        'wave': {
          '0%, 100%': { transform: 'scaleY(0.35)' },
          '50%': { transform: 'scaleY(1)' }
        }
      },
      animation: {
        'note-in': 'note-in 220ms cubic-bezier(0.2, 0, 0, 1) both',
        'float-in': 'float-in 220ms cubic-bezier(0.2, 0, 0, 1) both',
        'pulse-dot': 'pulse-dot 1.6s ease-in-out infinite',
        wave: 'wave 900ms ease-in-out infinite'
      }
    }
  },
  plugins: []
};
