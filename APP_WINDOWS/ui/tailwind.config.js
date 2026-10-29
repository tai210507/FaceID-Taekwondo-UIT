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
      boxShadow: {
        card: "0 12px 35px rgba(27, 62, 101, .07)",
      },
    },
  },
  plugins: [],
};
