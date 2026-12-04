import type { Config } from "tailwindcss";
// Palette as CSS variables so light mode can swap it (see scripts/generate-theme.cjs).
// eslint-disable-next-line @typescript-eslint/no-require-imports
const themeColors = require("./src/lib/theme/colors.cjs");

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
    // Tier colours for the trading cards are chosen in lib code.
    "./src/lib/cards/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        background: "var(--background)",
        foreground: "var(--foreground)",
        ...themeColors,
      },
      fontFamily: {
        sans: ["var(--font-geist-sans)", "system-ui", "sans-serif"],
        mono: ["var(--font-geist-mono)", "ui-monospace", "monospace"],
        display: ["var(--font-display)", "var(--font-geist-sans)", "system-ui", "sans-serif"],
      },
      keyframes: {
        shimmer: {
          "0%": { backgroundPosition: "150% 0" },
          "100%": { backgroundPosition: "-50% 0" },
        },
        holo: {
          "0%": { backgroundPosition: "0% 50%" },
          "100%": { backgroundPosition: "300% 50%" },
        },
        wiggle: {
          "0%, 100%": { transform: "rotate(0deg)" },
          "25%": { transform: "rotate(-14deg)" },
          "75%": { transform: "rotate(14deg)" },
        },
      },
      animation: {
        shimmer: "shimmer 2.2s ease-in-out infinite",
        wiggle: "wiggle 0.5s ease-in-out 3",
        holo: "holo 7s linear infinite",
      },
    },
  },
  plugins: [],
};
export default config;
