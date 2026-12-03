/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        push: '#f97316',
        pull: '#3b82f6',
        legs: '#22c55e',
        rest: '#6b7280',
      },
    },
  },
  plugins: [],
}
