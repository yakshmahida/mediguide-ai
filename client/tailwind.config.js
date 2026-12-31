/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        spruce: {
          50: '#F0F6F7',
          100: '#E0ECDE',
          200: '#CDE0C9',
          300: '#9BC7BE',
          400: '#68B2A0',
          500: '#4A9287',
          600: '#38787E',
          700: '#2C6975',
          800: '#214E57',
          900: '#18383F',
          950: '#102429',
        },
        sage: {
          50: '#F5FAF8',
          100: '#E0ECDE',
          200: '#CDE0C9',
          300: '#A4D0C2',
          400: '#7DC2B2',
          500: '#68B2A0',
          600: '#539787',
          700: '#40776A',
          800: '#30584F',
          900: '#223D37',
        },
        mint: {
          light: '#E0ECDE',
          soft: '#CDE0C9',
          border: '#B8D1B3',
        },
        surface: {
          50: '#F8FAF8',
          100: '#F1F6F3',
          200: '#E5EFEA',
          800: '#152427',
          900: '#0F1A1C',
          950: '#0A1214',
        },
      },
      fontFamily: {
        sans: ['Plus Jakarta Sans', 'Inter', 'system-ui', 'sans-serif'],
        display: ['Plus Jakarta Sans', 'Inter', 'system-ui', 'sans-serif'],
      },
      borderRadius: {
        'xl': '0.875rem',
        '2xl': '1.125rem',
        '3xl': '1.5rem',
      },
      boxShadow: {
        'subtle': '0 1px 3px rgba(44, 105, 117, 0.06), 0 1px 2px rgba(44, 105, 117, 0.04)',
        'card': '0 4px 16px -2px rgba(44, 105, 117, 0.08), 0 2px 6px -1px rgba(44, 105, 117, 0.04)',
        'card-hover': '0 10px 25px -3px rgba(44, 105, 117, 0.12), 0 4px 10px -2px rgba(44, 105, 117, 0.06)',
        'elevated': '0 20px 35px -5px rgba(44, 105, 117, 0.15), 0 8px 15px -3px rgba(44, 105, 117, 0.08)',
        'glow-sage': '0 0 20px rgba(104, 178, 160, 0.25)',
      },
      animation: {
        'fade-in': 'fadeIn 0.25s cubic-bezier(0.16, 1, 0.3, 1)',
        'slide-up': 'slideUp 0.3s cubic-bezier(0.16, 1, 0.3, 1)',
        'pulse-subtle': 'pulseSubtle 2.5s ease-in-out infinite',
      },
      keyframes: {
        fadeIn: { from: { opacity: '0' }, to: { opacity: '1' } },
        slideUp: { from: { opacity: '0', transform: 'translateY(8px)' }, to: { opacity: '1', transform: 'translateY(0)' } },
        pulseSubtle: {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.6' }
        },
      }
    },
  },
  plugins: [],
}
