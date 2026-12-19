/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        hbt: {
          navy: '#102A43',
          'navy-dark': '#0B1F33',
          'navy-light': '#1B3B5A',
          teal: '#269DA5',
          'teal-hover': '#1E7F86',
          'teal-soft': '#E6F6F7',
          'teal-tint': '#F0FAFB',
          'teal-border': '#A7E1E5',
          bg: '#F5F7F9',
          card: '#FFFFFF',
          border: '#E2E8F0',
        },
      },
      fontFamily: {
        sans: ['Inter', 'Noto Sans Tamil', 'system-ui', '-apple-system', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
