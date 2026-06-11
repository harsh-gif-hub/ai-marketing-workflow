/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#17202a',
        mist: '#f5f7fb',
        line: '#d9e1ec',
        teal: '#0f766e',
        coral: '#e45d45',
      },
      boxShadow: {
        panel: '0 1px 2px rgba(23, 32, 42, 0.08)',
      },
    },
  },
  plugins: [],
};
