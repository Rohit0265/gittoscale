/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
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
        "diagram-flow": {
          to: { strokeDashoffset: "0" },
        },
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
        "diagram-flow": "diagram-flow 2.5s linear infinite",
      },
    },
  },
  plugins: [
    require('lightswind/plugin')({ effect3d: false }),
    require('tailwindcss-animate'),
  ],
}

