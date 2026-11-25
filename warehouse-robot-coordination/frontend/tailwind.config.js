
/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: "class",

  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],

  theme: {
    extend: {
      fontFamily: {
        sans: ["Inter", "system-ui", "sans-serif"],
        display: ["Poppins", "system-ui", "sans-serif"],
      },

      colors: {
        background: "#F4F7FB",
        foreground: "#111827",
        primary: "#2563EB",
        secondary: "#0891B2",
        accent: "#7C3AED",
        success: "#16A34A",
        warning: "#F59E0B",
        danger: "#DC2626",
        muted: "#64748B",
        card: "#FFFFFF",
        border: "#E2E8F0",
        navy: "#111827",
        cardHover: "#F8FAFC",
      },
      borderRadius: {
        lg: "0.5rem",
        md: "0.375rem",
        sm: "0.25rem",
      },
    },
  },

  plugins: [],
};
