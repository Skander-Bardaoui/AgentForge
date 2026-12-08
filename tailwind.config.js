/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class',
  content: ['./src/renderer/index.html', './src/renderer/src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        background: 'var(--color-background)',
        scrim: 'var(--color-scrim)',
        surface: {
          DEFAULT: 'var(--color-surface)',
          muted: 'var(--color-surface-muted)',
        },
        line: {
          DEFAULT: 'var(--color-line)',
          strong: 'var(--color-line-strong)',
        },
        foreground: 'var(--color-foreground)',
        muted: 'var(--color-muted)',
        accent: {
          DEFAULT: 'var(--color-accent)',
          hover: 'var(--color-accent-hover)',
          tint: 'var(--color-accent-tint)',
          foreground: 'var(--color-on-accent)',
        },
        success: {
          DEFAULT: 'var(--color-success)',
          tint: 'var(--color-success-tint)',
          strong: 'var(--color-success-strong)',
        },
        warning: {
          DEFAULT: 'var(--color-warning)',
          tint: 'var(--color-warning-tint)',
          strong: 'var(--color-warning-strong)',
        },
        danger: {
          DEFAULT: 'var(--color-danger)',
          tint: 'var(--color-danger-tint)',
          strong: 'var(--color-danger-strong)',
        },
        terminal: {
          DEFAULT: 'var(--color-terminal)',
          foreground: 'var(--color-terminal-foreground)',
          muted: 'var(--color-terminal-muted)',
          border: 'var(--color-terminal-border)',
          error: 'var(--color-terminal-error)',
        },
      },
      borderColor: {
        DEFAULT: 'var(--color-line)',
      },
      fontFamily: {
        sans: ['Inter Variable', 'Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: [
          'JetBrains Mono Variable',
          'JetBrains Mono',
          'ui-monospace',
          'SFMono-Regular',
          'monospace',
        ],
      },
      fontSize: {
        'headline-lg': [
          '24px',
          { lineHeight: '32px', fontWeight: '600', letterSpacing: '-0.01em' },
        ],
        'headline-md': [
          '20px',
          { lineHeight: '28px', fontWeight: '600', letterSpacing: '-0.01em' },
        ],
        'headline-sm': ['16px', { lineHeight: '24px', fontWeight: '600' }],
        'body-md': ['14px', { lineHeight: '20px' }],
        'body-sm': ['13px', { lineHeight: '18px' }],
        'label-md': ['12px', { lineHeight: '16px', fontWeight: '500' }],
        'label-sm': ['11px', { lineHeight: '14px', fontWeight: '600' }],
        'mono-md': ['13px', { lineHeight: '20px' }],
        'mono-sm': ['12px', { lineHeight: '18px' }],
      },
      spacing: {
        rail: '260px',
        'gutter-xs': '4px',
        'gutter-sm': '8px',
        'gutter-md': '16px',
        'gutter-lg': '24px',
        'gutter-xl': '32px',
      },
      maxWidth: {
        content: '1100px',
        drawer: '480px',
      },
      borderRadius: {
        DEFAULT: '8px',
        sm: '4px',
        btn: '6px',
        md: '8px',
        lg: '12px',
      },
      boxShadow: {
        card: '0 1px 2px rgba(15, 23, 42, 0.06)',
        overlay: '0 12px 32px rgba(15, 23, 42, 0.16)',
      },
      transitionDuration: {
        120: '120ms',
        200: '200ms',
      },
      transitionTimingFunction: {
        'out-soft': 'cubic-bezier(0.2, 0, 0, 1)',
      },
      keyframes: {
        'fade-in': {
          from: { opacity: '0' },
          to: { opacity: '1' },
        },
        'surface-in': {
          from: { opacity: '0', transform: 'translateY(4px) scale(0.99)' },
          to: { opacity: '1', transform: 'translateY(0) scale(1)' },
        },
        'slide-in-right': {
          from: { transform: 'translateX(100%)' },
          to: { transform: 'translateX(0)' },
        },
        'toast-in': {
          from: { opacity: '0', transform: 'translateY(8px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
      },
      animation: {
        'fade-in': 'fade-in 150ms ease-out',
        'surface-in': 'surface-in 200ms cubic-bezier(0.2, 0, 0, 1)',
        'slide-in-right': 'slide-in-right 200ms cubic-bezier(0.2, 0, 0, 1)',
        'toast-in': 'toast-in 200ms cubic-bezier(0.2, 0, 0, 1)',
      },
    },
  },
  plugins: [],
};
