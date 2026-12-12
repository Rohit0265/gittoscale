/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        neutral: {
          950: '#0d1020', 900: '#151a31', 800: '#292f48', 700: '#404965',
          600: '#555e79', 500: '#818ba8', 400: '#acb5ce', 300: '#cbd2e7',
        },
        slate: {
          950: '#0b1024', 900: '#111730', 800: '#212943', 700: '#37415f',
          600: '#4c5772', 500: '#646f88', 300: '#cfd5e7', 200: '#e2e5f1',
          100: '#eff1fa', 50: '#f7f8fd',
        },
      },
      fontFamily: {
        sans: [
          'Inter',
          'ui-sans-serif',
          'system-ui',
          '-apple-system',
          'BlinkMacSystemFont',
          '"Segoe UI"',
          'Roboto',
          '"Helvetica Neue"',
          'Arial',
          'sans-serif',
        ],
        arial: ['Arial', 'Helvetica', '"Helvetica Neue"', 'sans-serif'],
        grotesk: ['"Arial Black"', 'Arial', 'Helvetica', 'sans-serif'],
        aleo: ['Aleo', 'Georgia', 'serif'],
        lora: ['Lora', 'Georgia', 'serif'],
        heading: ['Lora', 'Georgia', 'serif'],
      },
      maxWidth: {
        container: '80rem',
      },
      spacing: {
        128: '32rem',
      },
      keyframes: {
        "accordion-down": {
          from: { height: "0" },
          to: { height: "var(--radix-accordion-content-height)" },
        },
        "accordion-up": {
          from: { height: "var(--radix-accordion-content-height)" },
          to: { height: "0" },
        },
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
      },
    },
  },
  plugins: [
    require('lightswind/plugin')({ effect3d: false }),
    require('tailwindcss-animate'),
  ],
}

