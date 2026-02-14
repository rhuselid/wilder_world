/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        bark: "#3d2b1f",
        leaf: "#2d6a1e",
        meadow: "#a8c256",
        sky: "#87ceeb",
        water: "#3a7cbd",
      },
      fontFamily: {
        game: ['"Press Start 2P"', "monospace"],
      },
    },
  },
  plugins: [],
};
