import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        forest: {
          50: "#f3f7f4",
          100: "#e2ece6",
          700: "#1f4a3a",
          800: "#16382c",
          900: "#0f261e",
          950: "#0a1a14",
        },
        cream: {
          50: "#fbf8f2",
          100: "#f6f1e7",
          200: "#ebe3d2",
          300: "#ddd2bb",
        },
        gold: {
          300: "#e0c48a",
          400: "#c9a45c",
          500: "#b0893f",
          600: "#8d6c2e",
        },
      },
      fontFamily: {
        display: ["var(--font-display)", "Georgia", "serif"],
        sans: ["var(--font-sans)", "Segoe UI", "sans-serif"],
      },
      boxShadow: {
        card: "0 10px 30px rgba(15, 38, 30, 0.08)",
      },
    },
  },
  plugins: [],
};

export default config;
