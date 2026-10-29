/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#123052",
        ocean: "#0868e9",
        mist: "#f4f8fc",
        mint: "#0c9b73",
      },
      fontFamily: {
        sans: ["Roboto", "Arial", "sans-serif"],
      },
      fontSize: {
        xs: ["0.8125rem", "1.25rem"],
        sm: ["0.9375rem", "1.5rem"],
        base: ["1.0625rem", "1.625rem"],
        lg: ["1.25rem", "1.75rem"],
        xl: ["1.375rem", "1.875rem"],
        "2xl": ["1.625rem", "2rem"],
        "3xl": ["2rem", "2.25rem"],
        "4xl": ["2.5rem", "2.75rem"],
      },
      boxShadow: {
        card: "0 12px 35px rgba(27, 62, 101, .07)",
      },
    },
  },
  plugins: [],
};
