/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        cyber: {
          bg: '#0f172a', // Slate 900
          panel: '#1e293b', // Slate 800
          accent: '#06b6d4', // Cyan 500
          success: '#10b981', // Emerald 500
          danger: '#ef4444', // Red 500
          text: '#f1f5f9', // Slate 100
          muted: '#94a3b8', // Slate 400
        }
      },
      fontFamily: {
        mono: ['"Fira Code"', 'monospace'], // Tech feel
      }
    },
  },
  plugins: [],
}
